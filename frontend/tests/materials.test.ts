import { describe, expect, it } from "vitest";
import { FABRIC_IDS } from "../src/data/fabrics";
import { INK_IDS } from "../src/data/inks";
import {
  FABRIC_MATERIALS,
  WEAVE_TEXTURE_SIZE,
  createFabricBumpTexture,
  disposeFabricTextures,
  fabricBumpTexture,
  fabricProfile,
  patternHeight,
} from "../src/scene/fabric-materials";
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
      expect(fabricProfile(id).pattern).toBeTruthy();
    }
  });

  it("gives each fabric its own weave and relief", () => {
    const patterns = new Set(FABRIC_IDS.map((id) => fabricProfile(id).pattern));
    expect(patterns.size).toBe(FABRIC_IDS.length);

    // Fleece and puff terry rely on the deepest relief; polyester is nearly
    // flat so it stays visibly smoother.
    expect(fabricProfile("fleece").bumpScale).toBeGreaterThan(
      fabricProfile("polyester").bumpScale,
    );
    expect(fabricProfile("lacoste-pique").bumpScale).toBeGreaterThan(
      fabricProfile("cotton-combed").bumpScale,
    );
  });

  it("keeps every profile physically plausible", () => {
    for (const id of FABRIC_IDS) {
      const profile = fabricProfile(id);
      expect(profile.metalness).toBeGreaterThanOrEqual(0);
      expect(profile.metalness).toBeLessThanOrEqual(1);
      expect(profile.bumpScale).toBeGreaterThan(0);
      expect(profile.repeat).toBeGreaterThan(0);
    }
  });

  it("rejects an unknown fabric id", () => {
    expect(() => fabricProfile("silk" as never)).toThrow();
  });
});

describe("procedural weave", () => {
  it("is deterministic and stays in the 0..255 range", () => {
    for (const id of FABRIC_IDS) {
      const { pattern } = fabricProfile(id);
      const first = patternHeight(pattern, 3, 7);
      expect(patternHeight(pattern, 3, 7)).toBe(first);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(first).toBeLessThanOrEqual(255);
    }
  });

  it("builds a correctly sized, tiling bump texture", () => {
    const texture = createFabricBumpTexture("jersey");
    expect(texture.image.width).toBe(WEAVE_TEXTURE_SIZE);
    expect(texture.image.height).toBe(WEAVE_TEXTURE_SIZE);
    expect(texture.wrapS).toBe(1000); // THREE.RepeatWrapping
    expect(texture.wrapT).toBe(1000);
    const repeat = fabricProfile("jersey").repeat / 70;
    expect(texture.repeat.x).toBeCloseTo(repeat, 6);
    texture.dispose();
  });

  it("caches one texture per fabric and can release the cache", () => {
    disposeFabricTextures();
    const first = fabricBumpTexture("fleece");
    expect(fabricBumpTexture("fleece")).toBe(first);
    expect(fabricBumpTexture("polyester")).not.toBe(first);

    disposeFabricTextures();
    expect(fabricBumpTexture("fleece")).not.toBe(first);
    disposeFabricTextures();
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
