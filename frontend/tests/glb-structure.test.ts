import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MODEL_MANIFEST } from "../src/data/models";
import { ZONES, zonesForProduct } from "../src/data/zones";
import { parseGlb, validateGlb } from "./helpers/glb";

const frontendRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(frontendRoot, "..");

/** The raw Sketchfab source the pipeline consumes. It is not a baked garment. */
const PIPELINE_SOURCE_GLB = join(repoRoot, "assets", "t-shirt_lp.glb");

const GARMENT_DIRECTORIES: readonly string[] = [
  join(repoRoot, "assets"),
  join(frontendRoot, "public", "models"),
];

function glbFilesIn(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory)
    .filter((name) => name.toLowerCase().endsWith(".glb"))
    .sort()
    .map((name) => join(directory, name));
}

function garmentAssets(): string[] {
  return GARMENT_DIRECTORIES.flatMap(glbFilesIn).filter(
    (file) => resolve(file) !== resolve(PIPELINE_SOURCE_GLB),
  );
}

const allAssets = GARMENT_DIRECTORIES.flatMap(glbFilesIn);

describe("GLB asset structure", () => {
  it("finds the baked garment assets", () => {
    expect(allAssets.length).toBeGreaterThan(0);
  });

  it.each(allAssets)("parses %s as a glTF 2.0 container", (file) => {
    const bytes = readFileSync(file);
    const document = parseGlb(bytes);
    expect(document.version).toBe(2);
    expect(document.declaredLength).toBe(bytes.byteLength);
    expect(validateGlb(document)).toEqual([]);
  });

  it.each(garmentAssets())(
    "exposes the print zone meshes in %s",
    (file) => {
      const document = parseGlb(readFileSync(file));
      const meshNames = new Set(document.meshNames);
      for (const zone of ZONES.filter((entry) => entry.id !== "hood")) {
        const covered = zone.targetMeshes.some((mesh) =>
          meshNames.has(mesh),
        );
        expect(
          covered,
          `${file} has no mesh for the "${zone.id}" zone (${zone.targetMeshes.join(", ")})`,
        ).toBe(true);
      }
      // Two-panel garments split the front into body_front_L and body_front_R.
      const splitFront =
        meshNames.has("body_front_L") || meshNames.has("body_front_R");
      if (splitFront) {
        expect(meshNames.has("body_front_L")).toBe(true);
        expect(meshNames.has("body_front_R")).toBe(true);
      }
    },
  );

  it.each(MODEL_MANIFEST)(
    "exposes every registered zone in the $productId model",
    (asset) => {
      const file = join(frontendRoot, "public", asset.path.slice(1));
      const meshNames = new Set(parseGlb(readFileSync(file)).meshNames);
      for (const zone of zonesForProduct(asset.productId)) {
        expect(
          zone.targetMeshes.some((mesh) => meshNames.has(mesh)),
          `${asset.productId} has no mesh for the "${zone.id}" zone`,
        ).toBe(true);
      }
    },
  );
});
