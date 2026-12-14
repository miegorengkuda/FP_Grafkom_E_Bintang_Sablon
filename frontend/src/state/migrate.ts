import {
  isProductId,
  isSizeId,
  zonesForProduct,
  type ZoneId,
} from "../data";
import {
  CART_SCHEMA_VERSION,
  DRAFT_SCHEMA_VERSION,
  DEFAULT_COLOR_ID,
  DEFAULT_FABRIC_ID,
  DEFAULT_INK_ID,
  DEFAULT_PRODUCT_ID,
  DEFAULT_SIZE_ID,
  designIdForZone,
  isRecord,
  normalizeDesignPlacement,
  normalizeQuantity,
  resolveLegacyColorId,
  resolveLegacyDesignSource,
  resolveLegacyFabricId,
  resolveLegacyInkId,
  type Cart,
  type CartItem,
  type Config,
  type DesignPlacement,
  type Draft,
} from "./config";

/** Migrate one v1 design into the version 2 placement shape. */
export function migrateLegacyDesignV1(
  zoneId: ZoneId,
  raw: unknown,
): DesignPlacement | null {
  if (!isRecord(raw)) {
    return null;
  }
  const inkId =
    resolveLegacyInkId(typeof raw.ink === "string" ? raw.ink : "") ??
    DEFAULT_INK_ID;
  const source = resolveLegacyDesignSource(
    typeof raw.source === "string" ? raw.source : undefined,
  );
  return normalizeDesignPlacement(zoneId, {
    id: designIdForZone(zoneId),
    name: raw.name,
    image: raw.image,
    source,
    inkId,
    x: raw.x,
    y: raw.y,
    scale: raw.scale,
    rotation: raw.rotation,
  });
}

/**
 * Migrate a v1 config into the version 2 shape. The v1 payload stored the
 * colour as a hex value and the fabric and ink by label.
 */
export function migrateLegacyConfigV1(raw: unknown): Config | null {
  if (!isRecord(raw)) {
    return null;
  }
  const productId = isProductId(raw.product) ? raw.product : DEFAULT_PRODUCT_ID;
  const designs: Partial<Record<ZoneId, DesignPlacement>> = {};
  const rawDesigns = isRecord(raw.designs) ? raw.designs : {};
  for (const zone of zonesForProduct(productId)) {
    const design = rawDesigns[zone.id];
    if (design === undefined) {
      continue;
    }
    const migrated = migrateLegacyDesignV1(zone.id, design);
    if (migrated) {
      designs[zone.id] = migrated;
    }
  }
  return {
    productId,
    sizeId: isSizeId(raw.size) ? raw.size : DEFAULT_SIZE_ID,
    colorId:
      resolveLegacyColorId(typeof raw.color === "string" ? raw.color : "") ??
      DEFAULT_COLOR_ID,
    fabricId:
      resolveLegacyFabricId(typeof raw.fabric === "string" ? raw.fabric : "") ??
      DEFAULT_FABRIC_ID,
    quantity: normalizeQuantity(raw.quantity),
    designs,
  };
}

/**
 * Migrate a v1 draft. The editing id moves out of the payload and the
 * thumbnail that v1 leaked into the draft is dropped.
 */
export function migrateLegacyDraftV1(raw: unknown): Draft | null {
  const config = migrateLegacyConfigV1(raw);
  if (!config) {
    return null;
  }
  const editingId =
    isRecord(raw) && typeof raw.id === "string" && raw.id.length > 0
      ? raw.id
      : null;
  return {
    version: DRAFT_SCHEMA_VERSION,
    config,
    editingId,
  };
}

/**
 * Migrate a v1 cart. Items without an id and items that repeat an id are
 * dropped, so the migrated cart never holds duplicates.
 */
export function migrateLegacyCartV1(raw: unknown): Cart {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: CartItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = typeof entry.id === "string" && entry.id.length > 0 ? entry.id : null;
    if (!id || seen.has(id)) {
      continue;
    }
    const config = migrateLegacyConfigV1(entry);
    if (!config) {
      continue;
    }
    seen.add(id);
    items.push({
      id,
      version: CART_SCHEMA_VERSION,
      config,
      thumbnail: typeof entry.thumb === "string" ? entry.thumb : null,
    });
  }
  return items;
}
