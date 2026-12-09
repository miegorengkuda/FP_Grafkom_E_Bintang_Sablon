import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  MODEL_MANIFEST,
  MODEL_PATHS,
  zoneMeshNames,
} from "../src/data/models";
import { PRODUCT_IDS } from "../src/data/products";
import { SIZE_IDS } from "../src/data/sizes";
import { garmentUrl, prepareGarment } from "../src/scene/garment";
import { cameraDistance } from "../src/scene/camera-presets";
import {
  collectTargetMeshes,
  decalSize,
  projectDecals,
} from "../src/scene/decal";

const APEX = { x: 0.15, y: 0.1, scale: 1, rotation: 0 } as const;

/** Minimal garment stand-in matching the baked GLB mesh names. */
function makeGarment(): THREE.Group {
  const root = new THREE.Group();
  const add = (name: string, size: [number, number, number], position: [number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
    mesh.name = name;
    mesh.position.set(...position);
    root.add(mesh);
  };
  add("body_front", [1.1, 1.3, 0.2], [0, 0, 0]);
  add("body_back", [1.1, 1.3, 0.2], [0, 0, 0]);
  add("sleeve_L", [0.3, 1.2, 0.2], [1.2, 0, 0]);
  add("sleeve_R", [0.3, 1.2, 0.2], [-1.2, 0, 0]);
  return root;
}

describe("per-size model resolution", () => {
  it("resolves every manifest entry to its baked GLB path", () => {
    expect(MODEL_MANIFEST).toHaveLength(PRODUCT_IDS.length * SIZE_IDS.length);
    for (const asset of MODEL_MANIFEST) {
      expect(garmentUrl(asset.productId, asset.sizeId)).toBe(asset.path);
    }
  });

  it("resolves every product and size combination", () => {
    for (const productId of PRODUCT_IDS) {
      for (const sizeId of SIZE_IDS) {
        expect(garmentUrl(productId, sizeId)).toBe(MODEL_PATHS[productId][sizeId]);
      }
    }
  });
});

describe("camera presets", () => {
  it("frames bulkier garments farther away", () => {
    expect(cameraDistance("hoodie", 1)).toBeGreaterThan(cameraDistance("tshirt", 1));
  });

  it("pulls back on narrow canvases", () => {
    expect(cameraDistance("tshirt", 0.5)).toBeGreaterThan(cameraDistance("tshirt", 1));
  });

  it("clamps to the base distance on wide screens", () => {
    // aspect >= 1.15 -> factor saturates at 1, so no extra pull-back
    expect(cameraDistance("tshirt", 2)).toBeCloseTo(1.44, 6);
    expect(cameraDistance("tshirt", 1)).toBeGreaterThan(cameraDistance("tshirt", 2));
  });
});

describe("decal size", () => {
  it("keeps the aspect ratio for landscape artwork", () => {
    const { width, height } = decalSize(1, 2, false);
    expect(width).toBeCloseTo(0.16, 6);
    expect(height).toBeCloseTo(0.08, 6);
  });

  it("keeps the aspect ratio for portrait artwork", () => {
    const { width, height } = decalSize(1, 0.5, false);
    expect(width).toBeCloseTo(0.08, 6);
    expect(height).toBeCloseTo(0.16, 6);
  });

  it("uses a smaller extent and depth for sleeves", () => {
    const front = decalSize(1, 1, false);
    const sleeve = decalSize(1, 1, true);
    expect(sleeve.width).toBeLessThan(front.width);
    expect(sleeve.depth).toBeLessThan(front.depth);
  });
});

describe("decal projection", () => {
  it("collects only the requested meshes", () => {
    const garment = makeGarment();
    expect(collectTargetMeshes(garment, ["body_front"])).toHaveLength(1);
    expect(collectTargetMeshes(garment, ["body_front", "missing"])).toHaveLength(1);
    expect(collectTargetMeshes(garment, ["missing"])).toHaveLength(0);
  });

  it("projects a decal onto the front panel", () => {
    const garment = makeGarment();
    const geometries = projectDecals(garment, {
      ...APEX,
      zone: "front",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "front"),
    });
    expect(geometries).toHaveLength(1);
    const geometry = geometries[0];
    expect(geometry).toBeDefined();
    const position = geometry?.getAttribute("position");
    if (!position) {
      throw new Error("projected decal has no position attribute");
    }
    expect(position.count).toBeGreaterThan(0);
    for (let i = 0; i < position.count * 3; i += 1) {
      expect(Number.isFinite(position.array[i])).toBe(true);
    }
  });

  it("projects a decal onto the back panel", () => {
    const garment = makeGarment();
    const geometries = projectDecals(garment, {
      ...APEX,
      zone: "back",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "back"),
    });
    expect(geometries).toHaveLength(1);
  });

  it("projects a decal onto a sleeve zone", () => {
    const garment = makeGarment();
    const geometries = projectDecals(garment, {
      ...APEX,
      zone: "left",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "left"),
    });
    expect(geometries).toHaveLength(1);
  });

  it("grows with the design scale without stretching non-uniformly", () => {
    const small = projectDecals(makeGarment(), {
      ...APEX,
      scale: 0.6,
      zone: "front",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "front"),
    });
    const large = projectDecals(makeGarment(), {
      ...APEX,
      scale: 1.4,
      zone: "front",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "front"),
    });
    const radius = (list: typeof small) => {
      const geometry = list[0];
      if (!geometry) return 0;
      geometry.computeBoundingSphere();
      return geometry.boundingSphere?.radius ?? 0;
    };
    expect(radius(large)).toBeGreaterThan(radius(small));
  });

  it("projects through the center slit of split-front garments", () => {
    // Two panels with a gap at x = 0, like polo / coach jacket. A centered
    // design must still land — on both panels.
    const root = new THREE.Group();
    for (const [name, x] of [
      ["body_front_L", 0.45],
      ["body_front_R", -0.45],
    ] as const) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 1.3, 0.2),
        new THREE.MeshBasicMaterial(),
      );
      panel.name = name;
      panel.position.set(x, 0, 0);
      root.add(panel);
    }
    const geometries = projectDecals(root, {
      ...APEX,
      zone: "front",
      aspect: 1,
      targetMeshes: ["body_front_L", "body_front_R"],
    });
    expect(geometries).toHaveLength(2);
    for (const geometry of geometries) {
      geometry.computeBoundingSphere();
      expect(Number.isFinite(geometry.boundingSphere?.radius ?? Number.NaN)).toBe(true);
    }
  });

  it("uses 10 cm units for fallback UVs matching baked fabric tiles", () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.3, 0.2),
      new THREE.MeshStandardMaterial(),
    );
    mesh.name = "body_front";
    mesh.geometry.deleteAttribute("uv");
    root.add(mesh);

    const prepared = prepareGarment(root);
    const preparedMesh = prepared.root.children[0];
    expect(preparedMesh).toBeInstanceOf(THREE.Mesh);
    const uv = (preparedMesh as THREE.Mesh).geometry.getAttribute("uv");
    expect(uv).toBeDefined();

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let index = 0; index < uv.count; index += 1) {
      minX = Math.min(minX, uv.getX(index));
      maxX = Math.max(maxX, uv.getX(index));
      minY = Math.min(minY, uv.getY(index));
      maxY = Math.max(maxY, uv.getY(index));
    }
    expect(maxX - minX).toBeCloseTo(11, 6);
    expect(maxY - minY).toBeCloseTo(13, 6);
    prepared.dispose();
  });

  it("returns no geometry when the zone has no matching mesh", () => {
    const empty = new THREE.Group();
    const geometries = projectDecals(empty, {
      ...APEX,
      zone: "front",
      aspect: 1,
      targetMeshes: zoneMeshNames("tshirt", "front"),
    });
    expect(geometries).toEqual([]);
  });
});
