import { zonesForProduct, type ZoneId } from "../data";
import {
  CART_SCHEMA_VERSION,
  CART_STORAGE_KEY,
  DEFAULT_INK_ID,
  DRAFT_SCHEMA_VERSION,
  DRAFT_STORAGE_KEY,
  LEGACY_CART_STORAGE_KEY,
  LEGACY_DRAFT_STORAGE_KEY,
  createDraft,
  isRecord,
  normalizeCart,
  normalizeDraft,
  type Cart,
  type DesignPlacement,
  type Draft,
  type PrintLayer,
} from "./config";
import { migrateLegacyCartV1, migrateLegacyDraftV1 } from "./migrate";

export type StorageError = "quota" | "unavailable";

export interface StorageResult {
  readonly ok: boolean;
  readonly error: StorageError | null;
}

export interface LoadedDraft {
  readonly draft: Draft;
  /** True when the draft came from the legacy v1 key and was migrated. */
  readonly migrated: boolean;
  readonly error: StorageError | null;
}

export interface LoadedCart {
  readonly cart: Cart;
  /** True when the cart came from the legacy v1 key and was migrated. */
  readonly migrated: boolean;
  readonly error: StorageError | null;
}

/** The slice of the Web Storage API the state layer needs. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Largest draft payload written to localStorage, in bytes. Above the limit the
 * artwork is dropped so the placement still survives.
 */
export const DRAFT_MAX_BYTES = 512 * 1024;

/**
 * Access to localStorage. Reading the global can throw when storage is
 * blocked by the browser, so it is guarded.
 */
export function browserStorage(): KeyValueStorage | null {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function readJson(storage: KeyValueStorage, key: string): unknown {
  try {
    const text = storage.getItem(key);
    if (text === null) {
      return undefined;
    }
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function storedVersion(raw: unknown): number | null {
  if (!isRecord(raw)) {
    return null;
  }
  const version = raw.version;
  return typeof version === "number" && Number.isFinite(version)
    ? version
    : null;
}

/**
 * True when the payload was written by a build with a newer schema. Such a
 * payload is left untouched instead of being downgraded.
 */
function isFromNewerSchema(raw: unknown, currentVersion: number): boolean {
  const version = storedVersion(raw);
  return version !== null && version > currentVersion;
}

/** The cart is a list, so its schema version lives on every item. */
function cartIsFromNewerSchema(raw: unknown, currentVersion: number): boolean {
  if (!Array.isArray(raw)) {
    return false;
  }
  return raw.some((entry) => isFromNewerSchema(entry, currentVersion));
}

function removeKey(storage: KeyValueStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // A failed cleanup must never break the load.
  }
}

/**
 * Projection of the draft that is safe to persist. Thumbnail data URLs never
 * reach localStorage, even when a caller smuggles extra fields into a draft.
 */
export function sanitizeDraft(draft: Draft): Draft {
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  for (const zone of zonesForProduct(draft.config.productId)) {
    const design = draft.config.designs[zone.id];
    if (!design) {
      continue;
    }
    const hasExplicitLayers = Object.prototype.propertyIsEnumerable.call(
      design,
      "layers",
    );
    const layers: readonly PrintLayer[] | undefined = hasExplicitLayers
      ? design.layers?.map((layer) => ({
          id: layer.id,
          url: layer.url,
          name: layer.name,
          x: layer.x,
          y: layer.y,
          scale: layer.scale,
          rotation: layer.rotation,
        }))
      : undefined;
    designs[zone.id] = {
      id: design.id ?? `design-${zone.id}`,
      name: design.name ?? "Desain",
      image: design.image ?? "",
      source: design.source ?? "sample",
      inkId: design.inkId ?? DEFAULT_INK_ID,
      x: design.x ?? 0,
      y: design.y ?? 0,
      scale: design.scale ?? 1,
      rotation: design.rotation ?? 0,
      ...(layers ? { layers } : {}),
    };
  }
  return {
    version: DRAFT_SCHEMA_VERSION,
    config: {
      productId: draft.config.productId,
      sizeId: draft.config.sizeId,
      colorId: draft.config.colorId,
      fabricId: draft.config.fabricId,
      quantity: draft.config.quantity,
      designs,
    },
    editingId: draft.editingId,
  };
}

/** Copy of the draft without the artwork, used when the quota is tight. */
export function stripDraftArtwork(draft: Draft): Draft {
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  for (const zone of zonesForProduct(draft.config.productId)) {
    const design = draft.config.designs[zone.id];
    if (!design) {
      continue;
    }
    const hasExplicitLayers = Object.prototype.propertyIsEnumerable.call(
      design,
      "layers",
    );
    const layers = hasExplicitLayers
      ? design.layers?.map((layer) => ({ ...layer, url: "" }))
      : undefined;
    designs[zone.id] = {
      ...design,
      image: "",
      ...(layers ? { layers } : {}),
    };
  }
  return { ...draft, config: { ...draft.config, designs } };
}

function draftPayload(draft: Draft): string {
  const sanitized = sanitizeDraft(draft);
  const full = JSON.stringify(sanitized);
  if (byteLength(full) <= DRAFT_MAX_BYTES) {
    return full;
  }
  return JSON.stringify(stripDraftArtwork(sanitized));
}

/**
 * Persist the draft. The payload is projected onto the safe shape first, so a
 * thumbnail can never end up in the draft storage.
 */
export function saveDraft(
  draft: Draft,
  storage: KeyValueStorage | null = browserStorage(),
): StorageResult {
  if (!storage) {
    return { ok: false, error: "unavailable" };
  }
  try {
    storage.setItem(DRAFT_STORAGE_KEY, draftPayload(draft));
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "quota" };
  }
}

/**
 * Read the draft. A legacy v1 draft is migrated on the fly, rewritten under
 * the version 2 key and removed from the legacy key.
 */
export function loadDraft(
  storage: KeyValueStorage | null = browserStorage(),
): LoadedDraft {
  if (!storage) {
    return { draft: createDraft(), migrated: false, error: "unavailable" };
  }
  const stored = readJson(storage, DRAFT_STORAGE_KEY);
  if (stored !== undefined) {
    if (isFromNewerSchema(stored, DRAFT_SCHEMA_VERSION)) {
      return { draft: createDraft(), migrated: false, error: null };
    }
    return { draft: normalizeDraft(stored), migrated: false, error: null };
  }
  const legacy = readJson(storage, LEGACY_DRAFT_STORAGE_KEY);
  if (legacy !== undefined) {
    const migrated = migrateLegacyDraftV1(legacy);
    if (migrated) {
      const result = saveDraft(migrated, storage);
      removeKey(storage, LEGACY_DRAFT_STORAGE_KEY);
      return { draft: migrated, migrated: true, error: result.error };
    }
  }
  return { draft: createDraft(), migrated: false, error: null };
}

/** Persist the cart. */
export function saveCart(
  cart: Cart,
  storage: KeyValueStorage | null = browserStorage(),
): StorageResult {
  if (!storage) {
    return { ok: false, error: "unavailable" };
  }
  try {
    storage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "quota" };
  }
}

/**
 * Read the cart. A legacy v1 cart is migrated on the fly, rewritten under the
 * version 2 key and removed from the legacy key.
 */
export function loadCart(
  storage: KeyValueStorage | null = browserStorage(),
): LoadedCart {
  if (!storage) {
    return { cart: [], migrated: false, error: "unavailable" };
  }
  const stored = readJson(storage, CART_STORAGE_KEY);
  if (stored !== undefined) {
    if (cartIsFromNewerSchema(stored, CART_SCHEMA_VERSION)) {
      return { cart: [], migrated: false, error: null };
    }
    return { cart: normalizeCart(stored), migrated: false, error: null };
  }
  const legacy = readJson(storage, LEGACY_CART_STORAGE_KEY);
  if (legacy !== undefined) {
    const migrated = migrateLegacyCartV1(legacy);
    const result = saveCart(migrated, storage);
    removeKey(storage, LEGACY_CART_STORAGE_KEY);
    return { cart: migrated, migrated: true, error: result.error };
  }
  return { cart: [], migrated: false, error: null };
}
