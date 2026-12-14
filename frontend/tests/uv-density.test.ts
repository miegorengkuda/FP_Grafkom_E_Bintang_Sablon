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

function meshWithDensity(
  density?: number,
  width = 1,
  height = 1,
): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry();
  geometry.scale(width, height, 1);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial(),
  );
  if (density !== undefined) {
    mesh.userData["uvPerMetre"] = density;
  }
  return mesh;
}

describe("garment UV density", () => {
  it("prefers exported density and infers missing Blender metadata", () => {
    expect(uvPerMetreForMesh(meshWithDensity(1.5))).toBe(1.5);
    expect(uvPerMetreForMesh(meshWithDensity())).toBeCloseTo(1, 6);
  });

  it("keeps legacy planar assets at ten units per metre", () => {
    expect(uvPerMetreForMesh(meshWithDensity(undefined, 0.1, 0.1))).toBeCloseTo(
      LEGACY_UV_PER_METRE,
      6,
    );
  });

  it("uses the longitudinal scale of an anisotropic UV island", () => {
    expect(
      uvPerMetreForMesh(meshWithDensity(undefined, 0.4, 0.8)),
    ).toBeCloseTo(1.25, 6);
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

describe("normalized tshirt asset metadata", () => {
  const file = resolve(
    import.meta.dirname,
    "../public/models/tshirt.glb",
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
