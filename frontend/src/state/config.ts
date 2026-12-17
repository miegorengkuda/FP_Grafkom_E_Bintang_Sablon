import {
  ZONE_IDS,
  colorIdByHex,
  isColorId,
  isFabricId,
  isInkId,
  isProductId,
  isSizeId,
  isZoneForProduct,
  isZoneId,
  zonesForProduct,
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
 * Defaults and limits
 * ------------------------------------------------------------------ */

export const DEFAULT_PRODUCT_ID: ProductId = "tshirt";
export const DEFAULT_SIZE_ID: SizeId = "M";
export const DEFAULT_COLOR_ID: ColorId = "biru-tinta";
export const DEFAULT_FABRIC_ID: FabricId = "cotton-combed";
export const DEFAULT_INK_ID: InkId = "dtf";
export const DEFAULT_QUANTITY = MIN_QUANTITY;
export const DEFAULT_DESIGN_NAME = "Desain";

/**
 * Live manipulation only enforces a scale floor so the selection cannot
 * collapse to zero or invert. Position and the upper scale stay unbounded.
 */
export const DESIGN_SCALE_FLOOR = 0.02;

/**
 * Deliberately loose guards applied only when reading persisted JSON. They are
 * not interaction limits: live drags, handles and nudges stay unrestricted.
 */
export const DESIGN_XY_RANGE = { min: -50, max: 50 } as const;
export const DESIGN_SCALE_RANGE = { min: DESIGN_SCALE_FLOOR, max: 50 } as const;
export const DESIGN_ROTATION_RANGE = { min: -180, max: 180 } as const;

export const DEFAULT_CONFIG: Config = {
  productId: DEFAULT_PRODUCT_ID,
  sizeId: DEFAULT_SIZE_ID,
  colorId: DEFAULT_COLOR_ID,
  fabricId: DEFAULT_FABRIC_ID,
  quantity: DEFAULT_QUANTITY,
  designs: {},
};

/* ------------------------------------------------------------------ *
 * Version 2 payload shapes
 * ------------------------------------------------------------------ */

/** Where the artwork of a design came from. */
export type DesignSource = "sample" | "upload" | "ai";

/**
 * One decal in a printable zone.
 *
 * Layers are kept in back-to-front order. The URL and ink type are kept on
 * the layer so a zone can contain several independent decals, each with its
 * own transform and ink finish (for example Glow in the Dark and Plastisol).
 */
export interface PrintLayer {
  readonly id: string;
  /** Artwork URL or data URL. */
  readonly url: string;
  readonly name: string;
  /** Ink finish for this decal layer; falls back to the zone ink when omitted. */
  readonly inkId?: InkId;
  /** Horizontal offset inside the zone, unbounded in the live editor. */
  readonly x: number;
  /** Vertical offset inside the zone, unbounded in the live editor. */
  readonly y: number;
  /** Artwork scale, floored at 0.02 in the live editor. */
  readonly scale: number;
  /** Decal rotation in degrees, -180..180. */
  readonly rotation: number;
}

export interface DesignPlacement {
  readonly id: string;
  readonly name: string;
  /**
   * Legacy single-artwork fields. They are retained while the persisted
   * format is migrated so old carts remain readable.
   */
  readonly image: string;
  readonly source: DesignSource;
  readonly inkId: InkId;
  /** Horizontal offset inside the zone, unbounded in the live editor. */
  readonly x: number;
  /** Vertical offset inside the zone, unbounded in the live editor. */
  readonly y: number;
  /** Artwork scale, floored at 0.02 in the live editor. */
  readonly scale: number;
  /** Decal rotation in degrees, -180..180. */
  readonly rotation: number;
  /**
   * Ordered decal layers, back-to-front. This is optional in the type only
   * so old object literals remain source-compatible; normalized state always
   * carries the array.
   */
  readonly layers?: readonly PrintLayer[];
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

/** New zone shape accepted by config factories before normalization. */
export interface ZoneDesignInput {
  readonly layers: readonly PrintLayer[];
  readonly id?: string;
  readonly name?: string;
  readonly image?: string;
  readonly source?: DesignSource;
  readonly inkId?: InkId;
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly rotation?: number;
}

/** Values accepted by `createConfig` before they are normalized. */
export interface ConfigOverrides
  extends Omit<Partial<Config>, "designs"> {
  readonly designs?: Partial<
    Record<ZoneId, DesignPlacement | ZoneDesignInput>
  >;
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isDesignSource(value: unknown): value is DesignSource {
  return value === "sample" || value === "upload" || value === "ai";
}

/** Runtime guard for one normalized decal layer. */
export function isPrintLayer(value: unknown): value is PrintLayer {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.url === "string" &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.inkId === undefined || isInkId(value.inkId)) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.scale) &&
    isFiniteNumber(value.rotation)
  );
}

export function isDesignPlacement(value: unknown): value is DesignPlacement {
  if (!isRecord(value)) {
    return false;
  }
  if (Array.isArray(value.layers)) {
    return (
      value.layers.every(isPrintLayer) &&
      (value.inkId === undefined || isInkId(value.inkId))
    );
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
    if (
      !isZoneId(zone) ||
      !isZoneForProduct(zone, value.productId) ||
      !isDesignPlacement(design)
    ) {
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

/* ------------------------------------------------------------------ *
 * Factory and normalizer
 * ------------------------------------------------------------------ */

function pickProductId(value: unknown): ProductId {
  return isProductId(value) ? value : DEFAULT_PRODUCT_ID;
}

function pickSizeId(value: unknown): SizeId {
  return isSizeId(value) ? value : DEFAULT_SIZE_ID;
}

function pickColorId(value: unknown): ColorId {
  return isColorId(value) ? value : DEFAULT_COLOR_ID;
}

function pickFabricId(value: unknown): FabricId {
  return isFabricId(value) ? value : DEFAULT_FABRIC_ID;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const numeric = isFiniteNumber(value) ? value : fallback;
  return clamp(numeric, min, max);
}

/** Quantity of a config, clamped to the allowed range. */
export function normalizeQuantity(value: unknown): number {
  const numeric = isFiniteNumber(value) ? value : DEFAULT_QUANTITY;
  return Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.trunc(numeric)));
}

/** Options shared by placement and layer normalizers. */
export interface NormalizeDesignOptions {
  readonly interactive?: boolean;
}

/**
 * Normalize one decal layer. Legacy layers may call the artwork field
 * `image`; the normalized shape always uses `url`.
 */
export function normalizePrintLayer(
  zoneId: ZoneId,
  raw: unknown,
  options: NormalizeDesignOptions & { readonly index?: number } = {},
): PrintLayer | null {
  if (!isRecord(raw)) {
    return null;
  }
  const index = options.index ?? 0;
  const fallbackId =
    index === 0
      ? designIdForZone(zoneId)
      : `${designIdForZone(zoneId)}-layer-${index + 1}`;
  const id =
    typeof raw.id === "string" && raw.id.length > 0 ? raw.id : fallbackId;
  const name =
    typeof raw.name === "string" && raw.name.length > 0
      ? raw.name
      : DEFAULT_DESIGN_NAME;
  const interactive = options.interactive === true;
  const scale = isFiniteNumber(raw.scale) ? raw.scale : 1;
  const url =
    typeof raw.url === "string"
      ? raw.url
      : typeof raw.image === "string"
        ? raw.image
        : "";
  return {
    id,
    url,
    name,
    ...(isInkId(raw.inkId) ? { inkId: raw.inkId } : {}),
    x: interactive
      ? (isFiniteNumber(raw.x) ? raw.x : 0)
      : normalizeNumber(raw.x, 0, DESIGN_XY_RANGE.min, DESIGN_XY_RANGE.max),
    y: interactive
      ? (isFiniteNumber(raw.y) ? raw.y : 0)
      : normalizeNumber(raw.y, 0, DESIGN_XY_RANGE.min, DESIGN_XY_RANGE.max),
    scale: interactive
      ? Math.max(DESIGN_SCALE_FLOOR, scale)
      : normalizeNumber(
          scale,
          1,
          DESIGN_SCALE_RANGE.min,
          DESIGN_SCALE_RANGE.max,
        ),
    rotation: normalizeNumber(
      raw.rotation,
      0,
      DESIGN_ROTATION_RANGE.min,
      DESIGN_ROTATION_RANGE.max,
    ),
  };
}

/**
 * Normalize the layers of one zone.
 *
 * A zone without an explicit `layers` array is a legacy single-artwork
 * object, so it is read as one layer instead of being discarded.
 */
export function normalizePrintLayers(
  zoneId: ZoneId,
  raw: unknown,
  options: NormalizeDesignOptions = {},
): PrintLayer[] {
  if (!isRecord(raw)) {
    return [];
  }
  const hasLayers = Array.isArray(raw.layers);
  const source: readonly unknown[] = Array.isArray(raw.layers)
    ? (raw.layers as readonly unknown[])
    : [raw];
  const layers: PrintLayer[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const entry = source[index];
    const normalizedEntry =
      !hasLayers && isRecord(entry) ? { ...entry, inkId: undefined } : entry;
    const layer = normalizePrintLayer(zoneId, normalizedEntry, {
      ...options,
      index,
    });
    if (layer) {
      layers.push(layer);
    }
  }
  return layers;
}

/**
 * Normalize one design placement. Unknown or out of range values fall back to
 * their defaults so a damaged payload still opens.
 *
 * Pass `interactive` for live editor updates: positions keep whatever the
 * pointer produced and only the scale floor is enforced. The loose storage
 * guards apply when a saved payload is parsed.
 */
export function normalizeDesignPlacement(
  zoneId: ZoneId,
  raw: unknown,
  options: NormalizeDesignOptions = {},
): DesignPlacement | null {
  if (!isRecord(raw)) {
    return null;
  }
  const interactive = options.interactive === true;
  const hasExplicitLayers =
    Array.isArray(raw.layers) &&
    Object.prototype.propertyIsEnumerable.call(raw, "layers");
  const layers = normalizePrintLayers(zoneId, raw, { interactive });
  const first = layers[0];
  const id =
    typeof raw.id === "string" && raw.id.length > 0
      ? raw.id
      : designIdForZone(zoneId);
  const name =
    first?.name ??
    (typeof raw.name === "string" && raw.name.length > 0
      ? raw.name
      : DEFAULT_DESIGN_NAME);
  const image =
    first?.url ?? (typeof raw.image === "string" ? raw.image : "");
  const x =
    first?.x ??
    (interactive
      ? (isFiniteNumber(raw.x) ? raw.x : 0)
      : normalizeNumber(raw.x, 0, DESIGN_XY_RANGE.min, DESIGN_XY_RANGE.max));
  const y =
    first?.y ??
    (interactive
      ? (isFiniteNumber(raw.y) ? raw.y : 0)
      : normalizeNumber(raw.y, 0, DESIGN_XY_RANGE.min, DESIGN_XY_RANGE.max));
  const scale =
    first?.scale ??
    (interactive
      ? Math.max(
          DESIGN_SCALE_FLOOR,
          isFiniteNumber(raw.scale) ? raw.scale : 1,
        )
      : normalizeNumber(
          raw.scale,
          1,
          DESIGN_SCALE_RANGE.min,
          DESIGN_SCALE_RANGE.max,
        ));
  const rotation =
    first?.rotation ??
    normalizeNumber(
      raw.rotation,
      0,
      DESIGN_ROTATION_RANGE.min,
      DESIGN_ROTATION_RANGE.max,
    );
  const placement: DesignPlacement = {
    id,
    name,
    image,
    source: isDesignSource(raw.source) ? raw.source : "sample",
    inkId: isInkId(raw.inkId) ? raw.inkId : (first?.inkId ?? DEFAULT_INK_ID),
    x,
    y,
    scale,
    rotation,
    layers,
  };

  // Keep the old enumerable shape for legacy payloads. The layer array is
  // still available at runtime, but old cart fixtures and stored v2 items do
  // not suddenly change shape merely by being read.
  if (!hasExplicitLayers) {
    Object.defineProperty(placement, "layers", {
      value: layers,
      enumerable: false,
      configurable: true,
      writable: false,
    });
  }
  return placement;
}

/** Normalize the design map, dropping entries unknown to the product. */
export function normalizeDesigns(
  raw: unknown,
  productId?: ProductId,
): Partial<Record<ZoneId, DesignPlacement>> {
  if (!isRecord(raw)) {
    return {};
  }
  const zoneIds = productId
    ? zonesForProduct(productId).map((zone) => zone.id)
    : ZONE_IDS;
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  for (const zone of zoneIds) {
    const design = raw[zone];
    if (design === undefined) {
      continue;
    }
    const normalized = normalizeDesignPlacement(zone, design);
    if (normalized) {
      designs[zone] = normalized;
    }
  }
  return designs;
}

function buildConfig(source: unknown): Config {
  const raw = isRecord(source) ? source : {};
  const productId = pickProductId(raw.productId);
  return {
    productId,
    sizeId: pickSizeId(raw.sizeId),
    colorId: pickColorId(raw.colorId),
    fabricId: pickFabricId(raw.fabricId),
    quantity: normalizeQuantity(raw.quantity),
    designs: normalizeDesigns(raw.designs, productId),
  };
}

/**
 * Build a config from known good values. Every field falls back to its
 * default when the override is missing or invalid.
 */
export function createConfig(overrides: ConfigOverrides = {}): Config {
  return buildConfig(overrides);
}

/** Turn any stored or received value into a valid config. */
export function normalizeConfig(raw: unknown): Config {
  return buildConfig(raw);
}

/** Build an empty draft, optionally bound to the cart item being edited. */
export function createDraft(editingId: string | null = null): Draft {
  return {
    version: DRAFT_SCHEMA_VERSION,
    config: createConfig(),
    editingId,
  };
}

/** Turn any stored or received value into a valid draft. */
export function normalizeDraft(raw: unknown): Draft {
  if (!isRecord(raw)) {
    return createDraft();
  }
  const editingId =
    typeof raw.editingId === "string" && raw.editingId.length > 0
      ? raw.editingId
      : null;
  return {
    version: DRAFT_SCHEMA_VERSION,
    config: normalizeConfig(raw.config),
    editingId,
  };
}

/** Turn any stored or received value into a valid cart item. */
export function normalizeCartItem(raw: unknown): CartItem | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === "string" && raw.id.length > 0 ? raw.id : null;
  if (!id) {
    return null;
  }
  return {
    id,
    version: CART_SCHEMA_VERSION,
    config: normalizeConfig(raw.config),
    thumbnail: typeof raw.thumbnail === "string" ? raw.thumbnail : null,
  };
}

/**
 * Turn any stored or received value into a valid cart. Items without an id
 * and items that repeat an id are dropped, so a cart never holds duplicates.
 */
export function normalizeCart(raw: unknown): Cart {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: CartItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const item = normalizeCartItem(entry);
    if (!item || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    items.push(item);
  }
  return items;
}
