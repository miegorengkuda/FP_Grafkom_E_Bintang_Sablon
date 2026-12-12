import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { printFootprintUv } from "../src/scene/print-placement";
import {
  fabricTextureRepeat,
  LEGACY_UV_PER_METRE,
  uvPerMetreForMesh,
} from "../src/scene/uv-density";
import { parseGlb } from "./helpers/glb";

function meshWithDensity(density?: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  if (density !== undefined) {
    mesh.userData["uvPerMetre"] = density;
  }
  return mesh;
}

describe("garment UV density", () => {
  it("uses the exported density and keeps legacy assets unchanged", () => {
    expect(uvPerMetreForMesh(meshWithDensity(1.5))).toBe(1.5);
    expect(uvPerMetreForMesh(meshWithDensity())).toBe(LEGACY_UV_PER_METRE);
  });

  it("keeps the physical fabric tile size at 10 cm", () => {
    expect(fabricTextureRepeat(1.5)).toBeCloseTo(20 / 3, 6);
    expect(fabricTextureRepeat(LEGACY_UV_PER_METRE)).toBe(1);
  });

  it("converts physical print sizes into the mesh UV units", () => {
    expect(printFootprintUv("front", 1, 1).width).toBeCloseTo(1.6, 6);
    expect(printFootprintUv("front", 1, 1, 1.5).width).toBeCloseTo(0.24, 6);
    expect(printFootprintUv("left", 1, 1, 2).width).toBeCloseTo(0.166, 6);
  });
});

describe("normalized tshirt M asset metadata", () => {
  const file = resolve(
    import.meta.dirname,
    "../public/models/tshirt_M.glb",
  );
  const document = parseGlb(readFileSync(file));

  it("exports a physical density for every mesh", () => {
    const meshes = document.json.meshes ?? [];
    expect(meshes).toHaveLength(5);
    for (const mesh of meshes) {
      const density = mesh.extras?.["uvPerMetre"];
      expect(density).toBeTypeOf("number");
      if (typeof density === "number") {
        expect(density).toBeGreaterThan(0);
      }
    }
  });

  it("exports the same density on every named node", () => {
    const nodes = document.json.nodes ?? [];
    expect(nodes).toHaveLength(5);
    for (const node of nodes) {
      expect(node.extras?.["uvPerMetre"]).toBeTypeOf("number");
    }
  });

  it("preserves the scene metadata used by the asset validator", () => {
    const extras = document.json.scenes?.[0]?.extras;
    expect(extras?.["units"]).toBe("meter");
    expect(extras?.["shoulderX"]).toBeTypeOf("number");
    expect(extras?.["neckAnchor"]).toBeTypeOf("object");
  });
});
