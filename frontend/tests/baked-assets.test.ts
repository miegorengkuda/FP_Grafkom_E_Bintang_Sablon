import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_MANIFEST } from "../src/data/models";
import { measurementsFor } from "../src/data/products";
import publicManifest from "../public/models/manifest.json";
import { parseGlb } from "./helpers/glb";

describe("base garment assets", () => {
  it.each(publicManifest.models)(
    "keeps the $productId manifest fingerprint current",
    (asset) => {
      const file = resolve(
        import.meta.dirname,
        "../public",
        asset.path.slice(1),
      );
      const bytes = readFileSync(file);
      expect(bytes.byteLength).toBe(asset.bytes);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(
        asset.sha256,
      );
    },
  );

  it.each(MODEL_MANIFEST)("validates $productId", (asset) => {
    const file = resolve(import.meta.dirname, "../public", asset.path.slice(1));
    expect(statSync(file).size).toBeLessThanOrEqual(1_200_000);
    const doc = parseGlb(readFileSync(file));
    expect([...doc.meshNames].sort()).toEqual([...asset.meshNames].sort());
    const bounds = (doc.json.meshes ?? []).filter((m) => m.name?.startsWith("body_"))
      .flatMap((m) => m.primitives).map((p) => doc.json.accessors?.[p.attributes.POSITION ?? -1]);
    expect(bounds.length).toBeGreaterThan(0);
    const target = measurementsFor(asset.productId, "M");
    for (const [axis, cm] of [[0, target.chestCm], [1, target.lengthCm]] as const) {
      const min = Math.min(...bounds.map((b) => b?.min?.[axis] ?? NaN));
      const max = Math.max(...bounds.map((b) => b?.max?.[axis] ?? NaN));
      expect(Math.abs((max-min)*100-cm)).toBeLessThanOrEqual(1);
    }
    for (const mesh of doc.json.meshes ?? []) {
      for (const primitive of mesh.primitives) {
        expect(primitive.attributes.TEXCOORD_0).toBeTypeOf("number");
      }
    }
  });
});
