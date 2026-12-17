import {
  ASSET_SCHEMA_VERSION,
  emptyAssetLibrary,
  normalizeAssetLibrary,
  type AssetLibrary,
} from "./assets";
import { isRecord } from "./config";
import {
  browserStorage,
  type KeyValueStorage,
  type StorageError,
  type StorageResult,
} from "./persistence";

/** Storage key of the saved-asset library. */
export const ASSET_STORAGE_KEY = "bintang.assets.v1";

function assetPayload(library: AssetLibrary): string {
  return JSON.stringify({ version: ASSET_SCHEMA_VERSION, assets: library.assets });
}

/** Persist the library. A quota failure is reported, never thrown. */
export function saveAssets(
  library: AssetLibrary,
  storage: KeyValueStorage | null = browserStorage(),
): StorageResult {
  if (!storage) {
    return { ok: false, error: "unavailable" };
  }
  try {
    storage.setItem(ASSET_STORAGE_KEY, assetPayload(library));
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "quota" };
  }
}

export interface LoadedAssets {
  readonly library: AssetLibrary;
  /** True when the assets key was never written, so the caller may seed. */
  readonly missing: boolean;
  readonly error: StorageError | null;
}

/**
 * Read the library. A payload written by a newer schema is ignored, like the
 * draft and the cart do, and unreadable JSON falls back to an empty library.
 */
export function loadAssets(
  storage: KeyValueStorage | null = browserStorage(),
): LoadedAssets {
  if (!storage) {
    return { library: emptyAssetLibrary(), missing: false, error: "unavailable" };
  }
  let text: string | null;
  try {
    text = storage.getItem(ASSET_STORAGE_KEY);
  } catch {
    return { library: emptyAssetLibrary(), missing: false, error: "unavailable" };
  }
  if (text === null) {
    return { library: emptyAssetLibrary(), missing: true, error: null };
  }
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return { library: emptyAssetLibrary(), missing: false, error: null };
  }
  const version =
    isRecord(stored) && typeof stored.version === "number" ? stored.version : null;
  if (version !== null && version > ASSET_SCHEMA_VERSION) {
    return { library: emptyAssetLibrary(), missing: false, error: null };
  }
  return { library: normalizeAssetLibrary(stored), missing: false, error: null };
}