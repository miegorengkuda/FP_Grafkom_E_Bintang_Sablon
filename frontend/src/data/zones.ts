import type { ProductId } from "./products";

/**
 * Print-zone contract. A zone is one editable UV area on one product; the
 * availability list below keeps product-only surfaces out of other models.
 */
export const ZONE_IDS = ["front", "back", "left", "right", "hood"] as const;

export type ZoneId = (typeof ZONE_IDS)[number];

export interface ZoneDefinition {
  readonly id: ZoneId;
  readonly label: string;
  /**
   * Mesh names inside the baked GLB that the decal is projected onto.
   * `body_front` covers single-panel garments, `body_front_L`/`body_front_R`
   * cover the two-panel garments (polo and coach jacket).
   */
  readonly targetMeshes: readonly string[];
  /** Longest artwork edge at scale 1, in metres. */
  readonly printBaseMetres: number;
  /** True when the UV frame reads right-to-left on the 2D artboard. */
  readonly mirrored: boolean;
  /** Keep every printable UV island instead of collapsing them to one hull. */
  readonly includeAllIslands?: boolean;
  /** Optional placement anchor for a multi-island print area. */
  readonly anchorMode?: "first-island";
}

export const ZONES = [
  {
    id: "front",
    label: "Depan",
    targetMeshes: ["body_front", "body_front_L", "body_front_R"],
    printBaseMetres: 0.16,
    mirrored: false,
  },
  {
    id: "back",
    label: "Belakang",
    targetMeshes: ["body_back"],
    printBaseMetres: 0.16,
    mirrored: true,
  },
  {
    id: "left",
    label: "Lengan kiri",
    targetMeshes: ["sleeve_L"],
    printBaseMetres: 0.083,
    mirrored: false,
  },
  {
    id: "right",
    label: "Lengan kanan",
    targetMeshes: ["sleeve_R"],
    printBaseMetres: 0.083,
    mirrored: false,
  },
  {
    id: "hood",
    label: "Hood",
    targetMeshes: ["hood"],
    printBaseMetres: 0.16,
    mirrored: false,
    includeAllIslands: true,
    anchorMode: "first-island",
  },
] as const satisfies readonly ZoneDefinition[];

/** Print zones exposed by each product. */
export const PRODUCT_ZONE_IDS: Readonly<
  Record<ProductId, readonly ZoneId[]>
> = {
  tshirt: ["front", "back", "left", "right"],
  jersey: ["front", "back", "left", "right"],
  polo: ["front", "back", "left", "right"],
  "crew-neck": ["front", "back", "left", "right"],
  hoodie: ["front", "back", "left", "right", "hood"],
  "coach-jacket": ["front", "back", "left", "right"],
};

export function isZoneId(value: unknown): value is ZoneId {
  return (
    typeof value === "string" && (ZONE_IDS as readonly string[]).includes(value)
  );
}

export function zoneById(id: ZoneId): ZoneDefinition {
  const found = ZONES.find((zone) => zone.id === id);
  if (!found) {
    throw new Error(`Unknown zone id: ${id}`);
  }
  return found;
}

/** True when one product exposes a print zone. */
export function isZoneForProduct(id: ZoneId, productId: ProductId): boolean {
  return PRODUCT_ZONE_IDS[productId].includes(id);
}

/** Every print zone exposed by one product, in editor order. */
export function zonesForProduct(
  productId: ProductId,
): readonly ZoneDefinition[] {
  return PRODUCT_ZONE_IDS[productId].map((id) => zoneById(id));
}
