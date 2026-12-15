import { zonesForProduct, type ZoneId } from "../data";
import { isRecord, type Config, type DesignSource } from "./config";
import { removeZoneLayer, zoneLayers } from "./design";

/** Version of the persisted saved-asset library. Bump with a migration. */
export const ASSET_SCHEMA_VERSION = 1;

/** Artwork sources a customer can own. Samples stay gallery presets. */
export type SavedAssetSource = Extract<DesignSource, "upload" | "ai">;

/** One artwork the customer saved, independent of any placement. */
export interface SavedAsset {
  readonly id: string;
  readonly name: string;
  /** Lightweight artwork data URL. The URL is the identity of an asset. */
  readonly url: string;
  readonly source: SavedAssetSource;
  /** Epoch milliseconds. Zero for entries rebuilt from a draft. */
  readonly createdAt: number;
  /** Content hash of the original artwork kept in the high-resolution store. */
  readonly highResKey?: string;
}

/** Input accepted before an asset is normalized. */
export interface SavedAssetInput {
  readonly name: string;
  /** Artwork URL or data URL, mirroring `DesignInput.image`. */
  readonly image: string;
  readonly source: SavedAssetSource;
  /** Optional content hash for the original in the high-resolution store. */
  readonly highResKey?: string;
}

/** The saved-asset library, newest first. */
export interface AssetLibrary {
  readonly version: number;
  readonly assets: readonly SavedAsset[];
}

/**
 * Largest library payload persisted to localStorage, in bytes. Uploads are
 * resized to a 512 px PNG data URL, while the draft is capped at 512 KB and
 * the cart carries its own artwork, so the library keeps its own budget to
 * stay clear of the shared storage quota.
 */
export const ASSET_MAX_BYTES = 1.5 * 1024 * 1024;

/** Create a unique id for a newly saved asset. */
export function createAssetId(): string {
  try {
    return `asset-${globalThis.crypto.randomUUID()}`;
  } catch {
    return `asset-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function isSavedAssetSource(value: unknown): value is SavedAssetSource {
  return value === "upload" || value === "ai";
}

function assetName(value: unknown): string {
  return typeof value === "string" && value.length > 0 ? value : "Desain";
}

function assetCreatedAt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Turn any stored value into a valid saved asset, or null. */
export function normalizeSavedAsset(
  raw: unknown,
  id = createAssetId(),
): SavedAsset | null {
  if (!isRecord(raw)) {
    return null;
  }
  const url = raw.url;
  if (typeof url !== "string" || url.length === 0) {
    return null;
  }
  const highResKey =
    typeof raw.highResKey === "string" && raw.highResKey.length > 0
      ? raw.highResKey
      : null;
  return {
    id: typeof raw.id === "string" && raw.id.length > 0 ? raw.id : id,
    name: assetName(raw.name),
    url,
    source: isSavedAssetSource(raw.source) ? raw.source : "upload",
    createdAt: assetCreatedAt(raw.createdAt),
    ...(highResKey ? { highResKey } : {}),
  };
}

export function emptyAssetLibrary(): AssetLibrary {
  return { version: ASSET_SCHEMA_VERSION, assets: [] };
}

/**
 * Turn any stored value into a valid library. Invalid entries are dropped and
 * repeated URLs collapse to their first appearance.
 */
export function normalizeAssetLibrary(raw: unknown): AssetLibrary {
  if (!isRecord(raw)) {
    return emptyAssetLibrary();
  }
  const list = Array.isArray(raw.assets) ? raw.assets : [];
  const seen = new Set<string>();
  const assets: SavedAsset[] = [];
  for (const entry of list) {
    const asset = normalizeSavedAsset(entry);
    if (!asset || seen.has(asset.url)) {
      continue;
    }
    seen.add(asset.url);
    assets.push(asset);
  }
  return { version: ASSET_SCHEMA_VERSION, assets };
}

/** Rough JSON cost of one entry, in bytes. */
function assetBytes(asset: SavedAsset): number {
  return (
    asset.url.length +
    asset.name.length +
    (asset.highResKey?.length ?? 0) +
    96
  );
}

function libraryBytes(assets: readonly SavedAsset[]): number {
  return assets.reduce((total, asset) => total + assetBytes(asset), 0);
}

/** Drop the oldest entries until the library fits its byte budget. */
function applyBudget(library: AssetLibrary): AssetLibrary {
  const assets = [...library.assets];
  while (assets.length > 1 && libraryBytes(assets) > ASSET_MAX_BYTES) {
    assets.pop();
  }
  return { ...library, assets };
}

/**
 * Save artwork to the library. An existing URL moves to the front with its
 * name refreshed instead of becoming a second entry.
 */
export function addAsset(
  library: AssetLibrary,
  input: SavedAssetInput,
): AssetLibrary {
  const url = input.image;
  if (url.length === 0) {
    return library;
  }
  const previous = library.assets.find((asset) => asset.url === url);
  const entry: SavedAsset = previous
    ? {
        ...previous,
        name: assetName(input.name),
        createdAt: Date.now(),
        ...(input.highResKey ? { highResKey: input.highResKey } : {}),
      }
    : {
        id: createAssetId(),
        name: assetName(input.name),
        url,
        source: input.source,
        createdAt: Date.now(),
        ...(input.highResKey ? { highResKey: input.highResKey } : {}),
      };
  const rest = library.assets.filter((asset) => asset.url !== url);
  return applyBudget({ ...library, assets: [entry, ...rest] });
}

/** Remove one asset by id. Unknown ids leave the library untouched. */
export function removeAsset(library: AssetLibrary, id: string): AssetLibrary {
  if (!library.assets.some((asset) => asset.id === id)) {
    return library;
  }
  return { ...library, assets: library.assets.filter((asset) => asset.id !== id) };
}

/**
 * Library entries rebuilt from the placements of a config. Only artwork the
 * customer created is kept: gallery samples stay presets.
 */
export function assetsFromConfig(config: Config): readonly SavedAsset[] {
  const seen = new Set<string>();
  const assets: SavedAsset[] = [];
  for (const zone of zonesForProduct(config.productId)) {
    const design = config.designs[zone.id];
    if (!design || (design.source !== "upload" && design.source !== "ai")) {
      continue;
    }
    for (const layer of zoneLayers(design)) {
      if (layer.url.length === 0 || seen.has(layer.url)) {
        continue;
      }
      seen.add(layer.url);
      assets.push({
        id: createAssetId(),
        name: layer.name,
        url: layer.url,
        source: design.source,
        createdAt: 0,
      });
    }
  }
  return assets;
}

/**
 * Remove every layer that uses one artwork URL. Zones that become empty are
 * cleared, so deleting a file removes it from the garment too.
 */
export function stripAssetFromConfig(config: Config, url: string): Config {
  let next = config;
  for (const zone of zonesForProduct(config.productId)) {
    const design = next.designs[zone.id];
    if (!design) {
      continue;
    }
    const ids = zoneLayers(design)
      .filter((layer) => layer.url === url)
      .map((layer) => layer.id);
    for (const id of ids) {
      next = removeZoneLayer(next, zone.id, id);
    }
  }
  return next;
}

/** Zones that currently place each artwork URL, keyed by URL. */
export function assetUsage(
  config: Config,
): ReadonlyMap<string, readonly ZoneId[]> {
  const usage = new Map<string, ZoneId[]>();
  for (const zone of zonesForProduct(config.productId)) {
    const design = config.designs[zone.id];
    if (!design) {
      continue;
    }
    for (const layer of zoneLayers(design)) {
      if (layer.url.length === 0) {
        continue;
      }
      const zones = usage.get(layer.url);
      if (zones) {
        if (!zones.includes(zone.id)) {
          zones.push(zone.id);
        }
      } else {
        usage.set(layer.url, [zone.id]);
      }
    }
  }
  return usage;
}