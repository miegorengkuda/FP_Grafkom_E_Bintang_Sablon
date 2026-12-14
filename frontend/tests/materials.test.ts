import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { FABRIC_IDS } from "../src/data/fabrics";
import { INK_IDS } from "../src/data/inks";
import {
  FABRIC_MATERIALS,
  configureFabricTextureSet,
  fabricProfile,
  fabricTexturePaths,
  fabricTextureSet,
} from "../src/scene/fabric-materials";
import { applyFabricFinish, prepareGarment } from "../src/scene/garment";
import { INK_VISUALS, inkVisual } from "../src/scene/ink-profiles";
import {
  LIGHTING_PROFILES,
  isGlowMode,
  lightingProfile,
} from "../src/scene/lighting-profiles";
import {
  DEVICE_PIXEL_RATIO_RANGE,
  MAX_DEVICE_PIXEL_RATIO,
  cappedDpr,
} from "../src/scene/performance";

describe("fabric material profiles", () => {
  it("covers every fabric in the frozen contract", () => {
    expect(Object.keys(FABRIC_MATERIALS).sort()).toEqual(
      [...FABRIC_IDS].sort(),
    );
    for (const id of FABRIC_IDS) {
      expect(fabricProfile(id).normalScale).toBeGreaterThan(0);
    }
  });

  it("gives each fabric a distinct normal strength", () => {
    const strengths = new Set(
      FABRIC_IDS.map((id) => fabricProfile(id).normalScale),
    );
    expect(strengths.size).toBe(FABRIC_IDS.length);

    // Fleece and pique need a stronger normal than smooth polyester.
    expect(fabricProfile("fleece").normalScale).toBeGreaterThan(
      fabricProfile("polyester").normalScale,
    );
    expect(fabricProfile("lacoste-pique").normalScale).toBeGreaterThan(
      fabricProfile("cotton-combed").normalScale,
    );
  });

  it("keeps every profile physically plausible", () => {
    for (const id of FABRIC_IDS) {
      const profile = fabricProfile(id);
      expect(profile.metalness).toBeGreaterThanOrEqual(0);
      expect(profile.metalness).toBeLessThanOrEqual(1);
      expect(profile.normalScale).toBeGreaterThan(0);
      expect(profile.normalScale).toBeLessThanOrEqual(1);
    }
  });

  it("rejects an unknown fabric id", () => {
    expect(() => fabricProfile("silk" as never)).toThrow();
  });
});

describe("baked fabric maps", () => {
  const publicRoot = fileURLToPath(new URL("../public", import.meta.url));

  it("points at one complete map set for every fabric", () => {
    for (const id of FABRIC_IDS) {
      const paths = fabricTexturePaths(id);
      for (const path of Object.values(paths)) {
        expect(path).toBe(`/textures/${id}/${path.split("/").at(-1)}`);
        expect(existsSync(`${publicRoot}${path}`)).toBe(true);
      }
    }
  });

  it("rejects an unknown fabric id when resolving its maps", () => {
    expect(() => fabricTexturePaths("silk" as never)).toThrow();
  });

  it("validates and configures the three maps", () => {
    const maps = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
    configureFabricTextureSet(maps);

    expect(maps[0]?.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(maps[1]?.colorSpace).toBe(THREE.NoColorSpace);
    expect(maps[2]?.colorSpace).toBe(THREE.NoColorSpace);
    for (const map of maps) {
      expect(map.wrapS).toBe(THREE.RepeatWrapping);
      expect(map.wrapT).toBe(THREE.RepeatWrapping);
      expect(map.repeat.x).toBe(1);
      expect(map.repeat.y).toBe(1);
      expect(map.anisotropy).toBe(8);
    }

    expect(() => configureFabricTextureSet(maps.slice(0, 2))).toThrow();
    expect(() => fabricTextureSet(maps.slice(0, 2))).toThrow();
  });

  it("applies the PBR maps while leaving hardware alone", () => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: "#ffffff" }),
    );
    body.name = "body_front";
    body.userData["uvPerMetre"] = 10;
    const buttons = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: "#202020" }),
    );
    buttons.name = "buttons";
    root.add(body, buttons);

    const maps = {
      map: new THREE.Texture(),
      normal: new THREE.Texture(),
      roughness: new THREE.Texture(),
    };
    applyFabricFinish(root, {
      colorId: "biru-tinta",
      fabricId: "jersey",
      textures: maps,
    });

    const bodyMaterial = body.material as THREE.MeshStandardMaterial;
    const buttonMaterial = buttons.material as THREE.MeshStandardMaterial;
    expect(bodyMaterial.map).toBe(maps.map);
    expect(bodyMaterial.normalMap).toBe(maps.normal);
    expect(bodyMaterial.roughnessMap).toBe(maps.roughness);
    expect(bodyMaterial.normalScale.x).toBe(fabricProfile("jersey").normalScale);
    expect(bodyMaterial.bumpMap).toBeNull();
    expect(buttonMaterial.map).toBeNull();
    expect(buttonMaterial.color.getHexString()).toBe("202020");
  });

  it("tiles normalized UVs without mutating the shared fabric maps", () => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial(),
    );
    body.name = "body_front";
    body.userData["uvPerMetre"] = 2;
    root.add(body);

    const prepared = prepareGarment(root);
    const maps = {
      map: new THREE.Texture(),
      normal: new THREE.Texture(),
      roughness: new THREE.Texture(),
    };
    applyFabricFinish(prepared.root, {
      colorId: "biru-tinta",
      fabricId: "jersey",
      textures: maps,
    });

    const preparedBody = prepared.root.children[0];
    expect(preparedBody).toBeInstanceOf(THREE.Mesh);
    const material = (preparedBody as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    expect(material.map).not.toBe(maps.map);
    expect(material.map?.repeat.x).toBe(5);
    expect(material.normalMap?.repeat.y).toBe(5);
    expect(maps.map.repeat.x).toBe(1);
    expect(maps.normal.repeat.y).toBe(1);
    prepared.dispose();
  });
});

describe("ink visual profiles", () => {
  it("covers every ink in the frozen contract", () => {
    expect(Object.keys(INK_VISUALS).sort()).toEqual([...INK_IDS].sort());
  });

  it("only the glow ink emits and blooms", () => {
    for (const id of INK_IDS) {
      const visual = inkVisual(id);
      if (id === "glow") {
        expect(visual.glowIntensity).toBeGreaterThan(0);
        expect(visual.bloom).toBe(true);
      } else {
        expect(visual.glowIntensity).toBe(0);
        expect(visual.bloom).toBe(false);
      }
    }
  });

  it("keeps the five print methods visually distinguishable", () => {
    const lifts = INK_IDS.map((id) => inkVisual(id).lift);
    expect(new Set(lifts).size).toBe(INK_IDS.length);

    // Puff is the tallest ink, plastisol the glossiest.
    expect(inkVisual("puff").lift).toBeGreaterThan(inkVisual("rubber").lift);
    expect(inkVisual("plastisol").clearcoat).toBeGreaterThan(
      inkVisual("rubber").clearcoat,
    );
    expect(inkVisual("rubber").clearcoat).toBeLessThan(
      inkVisual("dtf").clearcoat,
    );
  });

  it("rejects an unknown ink id", () => {
    expect(() => inkVisual("foil" as never)).toThrow();
  });
});

describe("lighting profiles", () => {
  it("darkens the key light and environment at night", () => {
    const day = lightingProfile("day");
    const night = lightingProfile("night");
    expect(night.keyIntensity).toBeLessThan(day.keyIntensity);
    expect(night.ambientIntensity).toBeLessThan(day.ambientIntensity);
    expect(night.environmentIntensity).toBeLessThan(day.environmentIntensity);
    expect(night.keyColor).not.toBe(day.keyColor);
  });

  it("only unlocks glow in night mode", () => {
    expect(isGlowMode("night")).toBe(true);
    expect(isGlowMode("day")).toBe(false);
    expect(Object.keys(LIGHTING_PROFILES).sort()).toEqual(["day", "night"]);
  });
});

describe("device pixel ratio cap", () => {
  it("clamps high ratios and floors at one", () => {
    expect(cappedDpr(3)).toBe(MAX_DEVICE_PIXEL_RATIO);
    expect(cappedDpr(0.5)).toBe(1);
    expect(cappedDpr(Number.NaN)).toBe(1);
    expect(cappedDpr(1.5)).toBe(1.5);
    expect(DEVICE_PIXEL_RATIO_RANGE).toEqual([1, MAX_DEVICE_PIXEL_RATIO]);
  });
});
