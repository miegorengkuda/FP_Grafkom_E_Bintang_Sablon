import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MODEL_MANIFEST } from "../src/data/models";
import { zonesForProduct } from "../src/data/zones";
import { prepareGarment } from "../src/scene/garment";
import { printFootprintUv } from "../src/scene/print-placement";
import { buildGarmentPanels } from "../src/scene/uv-panels";
import { LEGACY_UV_PER_METRE } from "../src/scene/uv-density";

const loader = new GLTFLoader();

function loadGlb(path: string): Promise<GLTF> {
  return new Promise((resolvePromise, reject) => {
    const data = readFileSync(path);
    const arrayBuffer = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength,
    ) as ArrayBuffer;
    loader.parse(arrayBuffer, "", resolvePromise, reject);
  });
}

describe("updated garment UV assets", () => {
  it.each(MODEL_MANIFEST)(
    "keeps the $productId print zones at a physical scale",
    async (asset) => {
      const file = resolve(
        import.meta.dirname,
        "../public",
        asset.path.slice(1),
      );
      const gltf = await loadGlb(file);
      const prepared = prepareGarment(gltf.scene);

      try {
        const panels = buildGarmentPanels(prepared.root, asset.productId);
        for (const zone of zonesForProduct(asset.productId)) {
          const panel = panels.panels[zone.id];
          expect(
            panel,
            `${asset.productId} is missing the ${zone.id} UV panel`,
          ).toBeDefined();
          if (!panel) {
            continue;
          }

          expect(panel.outline.length).toBeGreaterThan(0);
          expect(panel.uvPerMetre).toBeGreaterThan(1);
          expect(panel.uvPerMetre).not.toBe(LEGACY_UV_PER_METRE);

          const footprint = printFootprintUv(
            zone.id,
            1,
            1,
            panel.uvPerMetre,
          );
          const uRange = panel.bounds.uMax - panel.bounds.uMin;
          const vRange = panel.bounds.vMax - panel.bounds.vMin;
          expect(footprint.width).toBeLessThan(uRange);
          expect(footprint.height).toBeLessThan(vRange);

          if (zone.id === "hood") {
            expect(panel.outline).toHaveLength(4);
            expect(panel.derived).toBe("boundary");
            const firstIsland = panel.outline[0];
            expect(firstIsland).toBeDefined();
            if (firstIsland) {
              const firstMinU = Math.min(
                ...firstIsland.map((point) => point.u),
              );
              const firstMaxU = Math.max(
                ...firstIsland.map((point) => point.u),
              );
              const firstMinV = Math.min(
                ...firstIsland.map((point) => point.v),
              );
              const firstMaxV = Math.max(
                ...firstIsland.map((point) => point.v),
              );
              expect(panel.anchor.u).toBeGreaterThanOrEqual(firstMinU);
              expect(panel.anchor.u).toBeLessThanOrEqual(firstMaxU);
              expect(panel.anchor.v).toBeGreaterThanOrEqual(firstMinV);
              expect(panel.anchor.v).toBeLessThanOrEqual(firstMaxV);
              expect(footprint.width).toBeLessThan(firstMaxU - firstMinU);
              expect(footprint.height).toBeLessThan(firstMaxV - firstMinV);
            }
            // The rim is tucked into a zero-area corner outside this range.
            expect(panel.bounds.uMax).toBeLessThan(0.9);
          }
        }
      } finally {
        prepared.dispose();
      }
    },
  );
});
