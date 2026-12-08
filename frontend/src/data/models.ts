import { PRODUCT_IDS, type ProductId } from "./products";
import { SIZE_IDS, type SizeId } from "./sizes";
import { ZONES, type ZoneId } from "./zones";

/**
 * Frozen asset contract.
 *
 * Every product is baked once per size by the pipeline
 * (`scripts/make_garments.py --all-sizes`). The runtime never scales a
 * garment, it only picks the file that matches the selected size.
 * The paths below are the source of truth for the public asset folder.
 */
export const MODEL_DIRECTORY = "/models/";

export interface ModelAsset {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  /** Public path of the baked GLB. */
  readonly path: string;
  /** Mesh names the baked GLB has to expose. */
  readonly meshNames: readonly string[];
}

/**
 * Meshes every baked garment must contain. The four print zones come first,
 * the remaining entries are the garment's own parts.
 */
export const GARMENT_MESH_NAMES: Readonly<
  Record<ProductId, readonly string[]>
> = {
  tshirt: ["body_front", "body_back", "sleeve_L", "sleeve_R", "collar"],
  jersey: ["body_front", "body_back", "sleeve_L", "sleeve_R", "collar"],
  polo: [
    "body_front_L",
    "body_front_R",
    "body_back",
    "sleeve_L",
    "sleeve_R",
    "collar",
    "placket",
    "buttons",
  ],
  "crew-neck": ["body_front", "body_back", "sleeve_L", "sleeve_R", "collar"],
  hoodie: [
    "body_front",
    "body_back",
    "sleeve_L",
    "sleeve_R",
    "hood",
    "pocket",
    "pocket_lip",
    "pocket_slit",
    "drawstring",
  ],
  "coach-jacket": [
    "body_front_L",
    "body_front_R",
    "body_back",
    "sleeve_L",
    "sleeve_R",
    "collar",
    "placket",
    "buttons",
    "pocket_L",
    "pocket_R",
    "pocket_slit",
  ],
};

/** Public path of every baked product/size pair. Frozen contract. */
export const MODEL_PATHS: Readonly<
  Record<ProductId, Readonly<Record<SizeId, string>>>
> = {
  tshirt: {
    S: "/models/tshirt_S.glb",
    M: "/models/tshirt_M.glb",
    L: "/models/tshirt_L.glb",
    XL: "/models/tshirt_XL.glb",
    XXL: "/models/tshirt_XXL.glb",
  },
  jersey: {
    S: "/models/jersey_S.glb",
    M: "/models/jersey_M.glb",
    L: "/models/jersey_L.glb",
    XL: "/models/jersey_XL.glb",
    XXL: "/models/jersey_XXL.glb",
  },
  polo: {
    S: "/models/polo_S.glb",
    M: "/models/polo_M.glb",
    L: "/models/polo_L.glb",
    XL: "/models/polo_XL.glb",
    XXL: "/models/polo_XXL.glb",
  },
  "crew-neck": {
    S: "/models/crew-neck_S.glb",
    M: "/models/crew-neck_M.glb",
    L: "/models/crew-neck_L.glb",
    XL: "/models/crew-neck_XL.glb",
    XXL: "/models/crew-neck_XXL.glb",
  },
  hoodie: {
    S: "/models/hoodie_S.glb",
    M: "/models/hoodie_M.glb",
    L: "/models/hoodie_L.glb",
    XL: "/models/hoodie_XL.glb",
    XXL: "/models/hoodie_XXL.glb",
  },
  "coach-jacket": {
    S: "/models/coach-jacket_S.glb",
    M: "/models/coach-jacket_M.glb",
    L: "/models/coach-jacket_L.glb",
    XL: "/models/coach-jacket_XL.glb",
    XXL: "/models/coach-jacket_XXL.glb",
  },
};

export const MODEL_MANIFEST: readonly ModelAsset[] = PRODUCT_IDS.flatMap(
  (productId) =>
    SIZE_IDS.map((sizeId) => ({
      productId,
      sizeId,
      path: MODEL_PATHS[productId][sizeId],
      meshNames: GARMENT_MESH_NAMES[productId],
    })),
);

export function modelAssetFor(
  productId: ProductId,
  sizeId: SizeId,
): ModelAsset {
  const asset = MODEL_MANIFEST.find(
    (entry) => entry.productId === productId && entry.sizeId === sizeId,
  );
  if (!asset) {
    throw new Error(`No baked model for ${productId} / ${sizeId}`);
  }
  return asset;
}

export function modelsForProduct(productId: ProductId): readonly ModelAsset[] {
  return MODEL_MANIFEST.filter((entry) => entry.productId === productId);
}

/** Meshes a decal is projected onto for one zone of one product. */
export function zoneMeshNames(
  productId: ProductId,
  zoneId: ZoneId,
): readonly string[] {
  const zone = ZONES.find((candidate) => candidate.id === zoneId);
  if (!zone) {
    throw new Error(`Unknown zone id: ${zoneId}`);
  }
  const available = GARMENT_MESH_NAMES[productId];
  return zone.targetMeshes.filter((mesh) => available.includes(mesh));
}
