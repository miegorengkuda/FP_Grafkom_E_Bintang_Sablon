import {
  colorIdByHex,
  isColorId,
  isFabricId,
  isInkId,
  isProductId,
  isSizeId,
  isZoneId,
  type ColorId,
  type FabricId,
  type InkId,
  type ProductId,
  type SizeId,
  type ZoneId,
} from "../data";

/* ------------------------------------------------------------------ *
 * Schema versions
 * ------------------------------------------------------------------ */

/** Version of the persisted draft payload. Bump together with a migration. */
export const DRAFT_SCHEMA_VERSION = 2;
/** Version of the persisted cart payload. Bump together with a migration. */
export const CART_SCHEMA_VERSION = 2;

export const DRAFT_STORAGE_KEY = "bintang.draft.v2";
export const CART_STORAGE_KEY = "bintang.cart.v2";

/** Storage keys written by the legacy v1 application, read once to migrate. */
export const LEGACY_DRAFT_STORAGE_KEY = "bintang.draft.v1";
export const LEGACY_CART_STORAGE_KEY = "bintang.cart.v1";

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 99;

/* ------------------------------------------------------------------ *
 * Version 2 payload shapes
 * ------------------------------------------------------------------ */

/** Where the artwork of a design came from. */
export type DesignSource = "sample" | "upload" | "ai";

export interface DesignPlacement {
  readonly id: string;
  readonly name: string;
  /** Artwork URL or data URL. */
  readonly image: string;
  readonly source: DesignSource;
  readonly inkId: InkId;
  /** Horizontal offset inside the zone, -1..1. */
  readonly x: number;
  /** Vertical offset inside the zone, -1..1. */
  readonly y: number;
  /** Decal scale, 0.4..1.45. */
  readonly scale: number;
  /** Decal rotation in degrees, -180..180. */
  readonly rotation: number;
}

/**
 * Everything the customer configured for one garment.
 *
 * A config never carries a cart item id. The identity of the item that is
 * being edited is tracked separately in `Draft.editingId`.
 */
export interface Config {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly colorId: ColorId;
  readonly fabricId: FabricId;
  readonly quantity: number;
  readonly designs: Readonly<Partial<Record<ZoneId, DesignPlacement>>>;
}

/** The studio state. Persisted on its own, never together with the cart. */
export interface Draft {
  readonly version: number;
  readonly config: Config;
  /** Cart item that is being edited, or null when a new item is composed. */
  readonly editingId: string | null;
}

/** One line of the cart. The thumbnail lives here and never in a draft. */
export interface CartItem {
  readonly id: string;
  readonly version: number;
  readonly config: Config;
  /** Rendered preview of the item, or null when it could not be captured. */
  readonly thumbnail: string | null;
}

export type Cart = readonly CartItem[];

/* ------------------------------------------------------------------ *
 * Version 1 payload shapes, kept for the migration
 * ------------------------------------------------------------------ */

export interface LegacyDesignV1 {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
  /** Ink label, for example "Glow in the Dark". */
  readonly ink: string;
  readonly image: string;
  readonly name: string;
  /** Source label, for example "Contoh", "Upload" or "AI demo". */
  readonly source?: string;
}

/**
 * The v1 draft and cart payloads. The legacy application stored the editing
 * id and even the thumbnail inside the draft, both are dropped on migration.
 */
export interface LegacyConfigV1 {
  readonly product: string;
  readonly size: string;
  /** Hex colour value, for example "#344b75". */
  readonly color: string;
  /** Fabric label, for example "Cotton Combed". */
  readonly fabric: string;
  readonly quantity: number;
  readonly designs: Readonly<Record<string, LegacyDesignV1>>;
  readonly id?: string | null;
  readonly thumb?: string | null;
}

export interface LegacyCartItemV1 extends LegacyConfigV1 {
  readonly id: string;
}

export type LegacyCartV1 = readonly LegacyCartItemV1[];

/* ------------------------------------------------------------------ *
 * Version 1 label to version 2 id lookups
 * ------------------------------------------------------------------ */

export const LEGACY_FABRIC_IDS: Readonly<Record<string, FabricId>> = {
  "Cotton Combed": "cotton-combed",
  Jersey: "jersey",
  "Lacoste/Pique": "lacoste-pique",
  Fleece: "fleece",
  "Baby Terry": "baby-terry",
  Polyester: "polyester",
  "Drill/Taslan": "drill-taslan",
};

export const LEGACY_INK_IDS: Readonly<Record<string, InkId>> = {
  DTF: "dtf",
  Plastisol: "plastisol",
  Rubber: "rubber",
  "Timbul / Puff": "puff",
  "Glow in the Dark": "glow",
};

export const LEGACY_DESIGN_SOURCES: Readonly<Record<string, DesignSource>> = {
  Contoh: "sample",
  Upload: "upload",
  "AI demo": "ai",
};

/** Fabric label used by v1 to the v2 fabric id. */
export function resolveLegacyFabricId(label: string): FabricId | null {
  return LEGACY_FABRIC_IDS[label] ?? null;
}

/** Ink label used by v1 to the v2 ink id. */
export function resolveLegacyInkId(label: string): InkId | null {
  return LEGACY_INK_IDS[label] ?? null;
}

/** Source label used by v1 to the v2 design source. */
export function resolveLegacyDesignSource(label: string | undefined): DesignSource {
  if (!label) {
    return "sample";
  }
  return LEGACY_DESIGN_SOURCES[label] ?? "sample";
}

/** Hex value used by v1 to the v2 colour id. */
export function resolveLegacyColorId(hex: string): ColorId | null {
  return colorIdByHex(hex);
}

/**
 * Deterministic id of a design inside a zone. Migrated v1 payloads use it so
 * the migration stays pure and reproducible.
 */
export function designIdForZone(zoneId: ZoneId): string {
  return `design-${zoneId}`;
}

/* ------------------------------------------------------------------ *
 * Runtime guards
 * ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isDesignSource(value: unknown): value is DesignSource {
  return value === "sample" || value === "upload" || value === "ai";
}

export function isDesignPlacement(value: unknown): value is DesignPlacement {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.name === "string" &&
    typeof value.image === "string" &&
    isDesignSource(value.source) &&
    isInkId(value.inkId) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.scale) &&
    isFiniteNumber(value.rotation)
  );
}

export function isConfig(value: unknown): value is Config {
  if (!isRecord(value)) {
    return false;
  }
  if (!isProductId(value.productId) || !isSizeId(value.sizeId)) {
    return false;
  }
  if (!isColorId(value.colorId) || !isFabricId(value.fabricId)) {
    return false;
  }
  const quantity = value.quantity;
  if (!isFiniteNumber(quantity) || quantity < MIN_QUANTITY) {
    return false;
  }
  const designs = value.designs;
  if (!isRecord(designs)) {
    return false;
  }
  for (const [zone, design] of Object.entries(designs)) {
    if (!isZoneId(zone) || !isDesignPlacement(design)) {
      return false;
    }
  }
  return true;
}

export function isDraft(value: unknown): value is Draft {
  if (!isRecord(value)) {
    return false;
  }
  if (value.version !== DRAFT_SCHEMA_VERSION) {
    return false;
  }
  if (!isConfig(value.config)) {
    return false;
  }
  return value.editingId === null || typeof value.editingId === "string";
}

export function isCartItem(value: unknown): value is CartItem {
  if (!isRecord(value)) {
    return false;
  }
  if (value.version !== CART_SCHEMA_VERSION) {
    return false;
  }
  if (typeof value.id !== "string" || value.id.length === 0) {
    return false;
  }
  if (!isConfig(value.config)) {
    return false;
  }
  return value.thumbnail === null || typeof value.thumbnail === "string";
}

export function isCart(value: unknown): value is Cart {
  return Array.isArray(value) && value.every((item) => isCartItem(item));
}
