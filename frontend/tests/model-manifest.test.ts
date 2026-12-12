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
import { ZONES } from "../src/data/zones";

describe("base model manifest", () => {
  it("covers every product", () => {
    expect(MODEL_MANIFEST).toHaveLength(PRODUCT_IDS.length);
  });

  it("uses unique public paths", () => {
    const paths = MODEL_MANIFEST.map((asset) => asset.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("names every base model file after its product", () => {
    for (const asset of MODEL_MANIFEST) {
      expect(asset.path).toBe(`/models/${asset.productId}.glb`);
      expect(MODEL_PATHS[asset.productId]).toBe(asset.path);
    }
  });

  it("resolves a model for every product", () => {
    for (const productId of PRODUCT_IDS) {
      expect(modelAssetFor(productId).path).toBe(MODEL_PATHS[productId]);
      expect(modelsForProduct(productId)).toHaveLength(1);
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
