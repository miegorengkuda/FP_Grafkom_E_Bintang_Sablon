import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { InkId } from "../src/data/inks";
import { inkById } from "../src/data/inks";
import { fabricById } from "../src/data/fabrics";
import type { DesignPlacement } from "../src/state/config";
import {
  applyFabricFinish,
  FABRIC_FINISH_SKIP_FLAG,
  prepareGarment,
} from "../src/scene/garment";
import { inkVisual } from "../src/scene/ink-profiles";
import { buildGarmentPanels } from "../src/scene/uv-panels";
import {
  canvasSizeForZone,
  ZonePrintLayer,
  type ZonePrintOptions,
} from "../src/scene/uv-print";

interface Fixture {
  readonly source: THREE.Group;
  readonly prepared: ReturnType<typeof prepareGarment>;
  readonly layer: ZonePrintLayer;
  readonly base: THREE.Mesh;
  readonly overlay: THREE.Mesh;
  readonly textures: {
    readonly map: THREE.Texture;
    readonly normal: THREE.Texture;
    readonly roughness: THREE.Texture;
  };
}

const fixtures: Fixture[] = [];

function canvasMock(): HTMLCanvasElement {
  const context = {
    globalCompositeOperation: "source-over",
    fillStyle: "#000000",
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;

  return {
    width: 1024,
    height: 1024,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
}

function designWithInk(inkId: InkId): DesignPlacement {
  return {
    id: "front-design",
    name: "Logo",
    image: "/logo.svg",
    source: "sample",
    inkId,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    layers: [
      {
        id: "layer-1",
        url: "/logo.svg",
        name: "Logo",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    ],
  };
}

function printOptions(
  designs: ZonePrintOptions["designs"],
  glow = false,
): ZonePrintOptions {
  return {
    colorId: "arang",
    fabricId: "jersey",
    designs,
    glow,
  };
}

function createFixture(): Fixture {
  vi.stubGlobal("document", {
    createElement: vi.fn(() => canvasMock()),
  });

  const source = new THREE.Group();
  const sourceMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
  );
  sourceMesh.name = "body_front";
  source.add(sourceMesh);

  const prepared = prepareGarment(source);
  const textures = {
    map: new THREE.Texture(),
    normal: new THREE.Texture(),
    roughness: new THREE.Texture(),
  };
  applyFabricFinish(prepared.root, {
    colorId: "arang",
    fabricId: "jersey",
    textures,
  });

  const panels = buildGarmentPanels(prepared.root, "tshirt");
  const layer = new ZonePrintLayer(prepared.root, "tshirt", panels);
  const base = prepared.root.children[0];
  if (!(base instanceof THREE.Mesh)) {
    throw new Error("Expected a prepared garment mesh");
  }
  const overlay = base.children.find(
    (child) =>
      child instanceof THREE.Mesh &&
      child.userData[FABRIC_FINISH_SKIP_FLAG] === true,
  );
  if (!(overlay instanceof THREE.Mesh)) {
    throw new Error("Expected a print overlay mesh");
  }

  const fixture = {
    source,
    prepared,
    layer,
    base,
    overlay,
    textures,
  };
  fixtures.push(fixture);
  return fixture;
}

function overlayMaterial(mesh: THREE.Mesh): THREE.MeshPhysicalMaterial {
  const material = mesh.material;
  if (!(material instanceof THREE.MeshPhysicalMaterial)) {
    throw new Error("Expected a physical print material");
  }
  return material;
}

function liftDistance(base: THREE.Mesh, overlay: THREE.Mesh): number {
  const sourcePosition = base.geometry.getAttribute("position");
  const overlayPosition = overlay.geometry.getAttribute("position");
  if (!sourcePosition || !overlayPosition) {
    throw new Error("Expected position attributes");
  }
  const dx = overlayPosition.getX(0) - sourcePosition.getX(0);
  const dy = overlayPosition.getY(0) - sourcePosition.getY(0);
  const dz = overlayPosition.getZ(0) - sourcePosition.getZ(0);
  return Math.hypot(dx, dy, dz);
}

afterEach(() => {
  for (const fixture of fixtures.splice(0)) {
    fixture.layer.dispose();
    fixture.prepared.dispose();
    fixture.textures.map.dispose();
    fixture.textures.normal.dispose();
    fixture.textures.roughness.dispose();
    fixture.source.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) {
          for (const item of material) {
            item.dispose();
          }
        } else {
          material.dispose();
        }
      }
    });
  }
  vi.unstubAllGlobals();
});

describe("UV print channel resolution", () => {
  it("uses 1024 px for torso and hood channels", () => {
    expect(canvasSizeForZone("front")).toEqual({ width: 1024, height: 1024 });
    expect(canvasSizeForZone("back")).toEqual({ width: 1024, height: 1024 });
    expect(canvasSizeForZone("hood")).toEqual({ width: 1024, height: 1024 });
  });

  it("uses 512 px for sleeve channels", () => {
    expect(canvasSizeForZone("left")).toEqual({ width: 512, height: 512 });
    expect(canvasSizeForZone("right")).toEqual({ width: 512, height: 512 });
  });
});

describe("UV print material updates", () => {
  it("applies the selected ink when a design is added after the first render", () => {
    const fixture = createFixture();
    fixture.layer.update(printOptions({}));

    const material = overlayMaterial(fixture.overlay);
    expect(material.bumpMap).toBeNull();

    fixture.layer.update(
      printOptions({ front: designWithInk("rubber") }),
    );

    const ink = inkById("rubber");
    const visual = inkVisual("rubber");
    expect(material.roughness).toBe(ink.roughness);
    expect(material.metalness).toBe(visual.metalness);
    expect(material.clearcoat).toBe(visual.clearcoat);
    expect(material.clearcoatRoughness).toBe(visual.clearcoatRoughness);
    expect(material.bumpMap).not.toBeNull();
    expect(material.bumpScale).toBe(ink.bumpScale);
    expect(material.alphaMap).not.toBeNull();

    const baseMaterial = fixture.base.material;
    expect(baseMaterial).toBeInstanceOf(THREE.MeshStandardMaterial);
    if (baseMaterial instanceof THREE.MeshStandardMaterial) {
      expect(baseMaterial.roughness).toBe(fabricById("jersey").roughness);
      expect(baseMaterial.bumpMap).toBeNull();
      expect(baseMaterial.emissiveMap).toBeNull();
    }
  });

  it("refreshes ink properties, glow, and physical lift on every change", () => {
    const fixture = createFixture();
    fixture.layer.update(
      printOptions({ front: designWithInk("rubber") }),
    );

    const material = overlayMaterial(fixture.overlay);
    expect(material.roughness).toBe(inkById("rubber").roughness);
    expect(liftDistance(fixture.base, fixture.overlay)).toBeCloseTo(
      inkVisual("rubber").lift,
      6,
    );

    fixture.layer.update(
      printOptions({ front: designWithInk("plastisol") }),
    );
    expect(material.roughness).toBe(inkById("plastisol").roughness);
    expect(material.metalness).toBe(inkVisual("plastisol").metalness);
    expect(material.clearcoat).toBe(inkVisual("plastisol").clearcoat);
    expect(material.bumpMap).toBeNull();
    expect(liftDistance(fixture.base, fixture.overlay)).toBeCloseTo(
      inkVisual("plastisol").lift,
      6,
    );

    fixture.layer.update(
      printOptions({ front: designWithInk("glow") }, true),
    );
    expect(material.emissiveMap).not.toBeNull();
    expect(material.emissive.getHexString()).toBe(
      inkVisual("glow").glowColor.slice(1),
    );
    expect(material.emissiveIntensity).toBe(inkVisual("glow").glowIntensity);
    expect(material.toneMapped).toBe(false);

    fixture.layer.update(printOptions({ front: designWithInk("glow") }, false));
    expect(material.emissiveMap).toBeNull();
    expect(material.emissiveIntensity).toBe(0);
    expect(material.toneMapped).toBe(true);
  });

  it("clears ink properties and lift when the design is removed", () => {
    const fixture = createFixture();
    fixture.layer.update(
      printOptions({ front: designWithInk("puff") }),
    );

    const material = overlayMaterial(fixture.overlay);
    expect(material.bumpMap).not.toBeNull();
    expect(liftDistance(fixture.base, fixture.overlay)).toBeGreaterThan(0);

    fixture.layer.update(printOptions({}));

    expect(material.roughness).toBe(1);
    expect(material.metalness).toBe(0);
    expect(material.clearcoat).toBe(0);
    expect(material.bumpMap).toBeNull();
    expect(material.bumpScale).toBe(0);
    expect(material.emissiveMap).toBeNull();
    expect(liftDistance(fixture.base, fixture.overlay)).toBeCloseTo(0, 6);
  });

  it("does not let the fabric finish overwrite the ink overlay", () => {
    const fixture = createFixture();
    fixture.layer.update(
      printOptions({ front: designWithInk("rubber") }),
    );

    const material = overlayMaterial(fixture.overlay);
    const overlayMap = material.map;
    const bumpMap = material.bumpMap;

    applyFabricFinish(fixture.prepared.root, {
      colorId: "kapur",
      fabricId: "fleece",
      textures: fixture.textures,
    });

    expect(material.map).toBe(overlayMap);
    expect(material.bumpMap).toBe(bumpMap);
    expect(material.roughness).toBe(inkById("rubber").roughness);
    expect(material.metalness).toBe(inkVisual("rubber").metalness);
  });

  it("renders separate ink overlays when two decals in the same zone use different inks", () => {
    const fixture = createFixture();
    const multiInkDesign: DesignPlacement = {
      id: "front-design",
      name: "Multi",
      image: "/glow.png",
      source: "sample",
      inkId: "glow",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      layers: [
        {
          id: "layer-glow",
          url: "/glow.png",
          name: "Glow",
          inkId: "glow",
          x: -0.1,
          y: 0,
          scale: 1,
          rotation: 0,
        },
        {
          id: "layer-plastisol",
          url: "/plastisol.png",
          name: "Plastisol",
          inkId: "plastisol",
          x: 0.1,
          y: 0,
          scale: 1,
          rotation: 0,
        },
      ],
    };

    fixture.layer.update(printOptions({ front: multiInkDesign }, true));

    const overlays = fixture.base.children.filter(
      (child): child is THREE.Mesh =>
        child instanceof THREE.Mesh &&
        child.userData[FABRIC_FINISH_SKIP_FLAG] === true,
    );
    expect(overlays).toHaveLength(2);

    const glowMat = overlayMaterial(overlays[0]!);
    const plastisolMat = overlayMaterial(overlays[1]!);

    expect(overlays[0]!.visible).toBe(true);
    expect(overlays[1]!.visible).toBe(true);

    expect(glowMat.emissiveMap).not.toBeNull();
    expect(glowMat.emissiveIntensity).toBe(inkVisual("glow").glowIntensity);
    expect(glowMat.toneMapped).toBe(false);
    expect(glowMat.roughness).toBe(inkById("glow").roughness);
    expect(liftDistance(fixture.base, overlays[0]!)).toBeCloseTo(
      inkVisual("glow").lift,
      6,
    );

    expect(plastisolMat.emissiveMap).toBeNull();
    expect(plastisolMat.emissiveIntensity).toBe(0);
    expect(plastisolMat.toneMapped).toBe(true);
    expect(plastisolMat.roughness).toBe(inkById("plastisol").roughness);
    expect(plastisolMat.clearcoat).toBe(inkVisual("plastisol").clearcoat);
    expect(plastisolMat.metalness).toBe(inkVisual("plastisol").metalness);
    expect(liftDistance(fixture.base, overlays[1]!)).toBeCloseTo(
      inkVisual("plastisol").lift,
      6,
    );

    // Reverting to a single ink hides the second overlay slot cleanly
    fixture.layer.update(printOptions({ front: designWithInk("dtf") }, false));
    expect(overlays[0]!.visible).toBe(true);
    expect(overlays[1]!.visible).toBe(false);
  });
});
