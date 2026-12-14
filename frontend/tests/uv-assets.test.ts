import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MODEL_MANIFEST } from "../src/data/models";
import { ZONE_IDS } from "../src/data/zones";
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
        for (const zone of ZONE_IDS) {
          const panel = panels.panels[zone];
          expect(panel, `${asset.productId} is missing the ${zone} UV panel`)
            .toBeDefined();
          if (!panel) {
            continue;
          }

          expect(panel.outline.length).toBeGreaterThan(0);
          expect(panel.uvPerMetre).toBeGreaterThan(1);
          expect(panel.uvPerMetre).not.toBe(LEGACY_UV_PER_METRE);

          const footprint = printFootprintUv(
            zone,
            1,
            1,
            panel.uvPerMetre,
          );
          const uRange = panel.bounds.uMax - panel.bounds.uMin;
          const vRange = panel.bounds.vMax - panel.bounds.vMin;
          expect(footprint.width).toBeLessThan(uRange);
          expect(footprint.height).toBeLessThan(vRange);
        }
      } finally {
        prepared.dispose();
      }
    },
  );
});
