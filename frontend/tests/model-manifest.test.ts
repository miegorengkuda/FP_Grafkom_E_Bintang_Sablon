import { describe, expect, it } from "vitest";
import {
  GARMENT_MESH_NAMES,
  MODEL_MANIFEST,
  MODEL_PATHS,
  modelAssetFor,
  modelsForProduct,
  zoneMeshNames,
} from "../src/data/models";
import { PRODUCT_IDS } from "../src/data/products";
import { SIZE_IDS } from "../src/data/sizes";
import { ZONES } from "../src/data/zones";

describe("per-size model manifest", () => {
  it("covers every product and size", () => {
    expect(MODEL_MANIFEST).toHaveLength(
      PRODUCT_IDS.length * SIZE_IDS.length,
    );
  });

  it("uses unique public paths", () => {
    const paths = MODEL_MANIFEST.map((asset) => asset.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("names every baked file after its product and size", () => {
    for (const asset of MODEL_MANIFEST) {
      expect(asset.path).toBe(
        `/models/${asset.productId}_${asset.sizeId}.glb`,
      );
      expect(MODEL_PATHS[asset.productId][asset.sizeId]).toBe(asset.path);
    }
  });

  it("resolves a model for every product and size", () => {
    for (const productId of PRODUCT_IDS) {
      for (const sizeId of SIZE_IDS) {
        expect(modelAssetFor(productId, sizeId).path).toBe(
          MODEL_PATHS[productId][sizeId],
        );
      }
      expect(modelsForProduct(productId)).toHaveLength(SIZE_IDS.length);
    }
  });

  it("exposes a mesh for every print zone", () => {
    for (const productId of PRODUCT_IDS) {
      expect(GARMENT_MESH_NAMES[productId].length).toBeGreaterThan(0);
      for (const zone of ZONES) {
        expect(zoneMeshNames(productId, zone.id).length).toBeGreaterThan(0);
      }
    }
  });
});
