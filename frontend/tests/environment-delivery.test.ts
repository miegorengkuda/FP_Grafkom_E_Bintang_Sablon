import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FloatType } from "three";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { HDRI_PATHS } from "../src/scene/environment-assets";
import { parseGlb, validateGlb } from "./helpers/glb";

const publicRoot = resolve(import.meta.dirname, "../public");
function hdr(path: string) {
  const bytes = readFileSync(resolve(publicRoot, path.slice(1)));
  return new RGBELoader().setDataType(FloatType).parse(Uint8Array.from(bytes).buffer);
}

describe("environment delivery", () => {
  it("decodes both runtime HDR URLs with the actual Three.js loader", () => {
    const images = [hdr(HDRI_PATHS.day), hdr(HDRI_PATHS.night)];
    const means = images.map((image) => {
      expect(image.width).toBe(512);
      expect(image.height).toBe(256);
      let sum = 0;
      let peak = 0;
      const data = image.data;
      if (!data || !image.width || !image.height) throw new Error("HDR data missing");
      expect(Array.from(data).every(Number.isFinite)).toBe(true);
      for (let i = 0; i < data.length; i++) {
        const value = data[i] ?? NaN;
        if (i % 4 !== 3) { sum += value; peak = Math.max(peak, value); }
      }
      expect(peak).toBeGreaterThan(1); // Real HDR values, not a renamed LDR image.
      return sum / (image.width * image.height * 3);
    });
    expect(means[0] ?? 0).toBeGreaterThan((means[1] ?? Infinity)*5);
  });
  it.each(["mannequin/bust", "mannequin/stand", "wardrobe/rack", "wardrobe/shelf", "wardrobe/hanger"])(
    "ships %s as a single-mesh, single-material GLB", (name) => {
      const doc = parseGlb(readFileSync(resolve(publicRoot, `${name}.glb`)));
      expect(validateGlb(doc)).toEqual([]);
      expect(doc.json.meshes).toHaveLength(1);
      expect(doc.json.materials).toHaveLength(1);
      expect(doc.json.meshes?.[0]?.primitives).toHaveLength(1);
    },
  );
});
