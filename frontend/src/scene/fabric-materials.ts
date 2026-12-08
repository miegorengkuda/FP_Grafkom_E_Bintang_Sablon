import * as THREE from "three";
import type { FabricId } from "../data/fabrics";

/** Weave patterns rendered as a procedural bump map per fabric. */
export type FabricPattern =
  | "plain"
  | "rib"
  | "pique"
  | "fleece"
  | "terry"
  | "smooth"
  | "twill";

/**
 * Scene-level material response layered on top of the frozen fabric contract.
 * Roughness stays in `data/fabrics.ts`; this adds the texture and metalness
 * details the renderer needs so the seven fabrics differ without lighting.
 */
export interface FabricMaterialProfile {
  readonly metalness: number;
  /** Bump relief of the weave, in metres. */
  readonly bumpScale: number;
  /** Procedural weave pattern used to build the bump texture. */
  readonly pattern: FabricPattern;
  /** Weave tiles per metre of fabric. */
  readonly repeat: number;
}

export const FABRIC_MATERIALS: Readonly<Record<FabricId, FabricMaterialProfile>> =
  {
    "cotton-combed": {
      metalness: 0,
      bumpScale: 0.0008,
      pattern: "plain",
      repeat: 96,
    },
    jersey: { metalness: 0, bumpScale: 0.0005, pattern: "rib", repeat: 108 },
    "lacoste-pique": {
      metalness: 0,
      bumpScale: 0.0015,
      pattern: "pique",
      repeat: 64,
    },
    fleece: {
      metalness: 0,
      bumpScale: 0.0021,
      pattern: "fleece",
      repeat: 44,
    },
    "baby-terry": {
      metalness: 0,
      bumpScale: 0.0017,
      pattern: "terry",
      repeat: 52,
    },
    polyester: {
      metalness: 0.12,
      bumpScale: 0.0003,
      pattern: "smooth",
      repeat: 120,
    },
    "drill-taslan": {
      metalness: 0.02,
      bumpScale: 0.0013,
      pattern: "twill",
      repeat: 68,
    },
  };

/** Edge length of one procedural weave tile, in texels. */
export const WEAVE_TEXTURE_SIZE = 32;

/**
 * Weave textures are tiny (32x32) and bounded to the seven fabrics, so they
 * are cached for the lifetime of the page instead of rebuilt on every garment
 * swap. The cache owns them; callers must not dispose the returned texture.
 */
const TEXTURE_CACHE = new Map<FabricId, THREE.DataTexture>();

/** Cached bump texture for a fabric, built on first use. */
export function fabricBumpTexture(id: FabricId): THREE.DataTexture {
  const cached = TEXTURE_CACHE.get(id);
  if (cached) {
    return cached;
  }
  const texture = createFabricBumpTexture(id);
  TEXTURE_CACHE.set(id, texture);
  return texture;
}

/** Release every cached weave texture. Used when the scene unmounts for good. */
export function disposeFabricTextures(): void {
  for (const texture of TEXTURE_CACHE.values()) {
    texture.dispose();
  }
  TEXTURE_CACHE.clear();
}

export function fabricProfile(id: FabricId): FabricMaterialProfile {
  const profile = FABRIC_MATERIALS[id];
  if (!profile) {
    throw new Error(`Unknown fabric id: ${id}`);
  }
  return profile;
}

/** Deterministic 0..1 hash used by the fleece noise pattern. */
function noise(x: number, y: number): number {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Height in 0..255 of one texel of a weave pattern. Pure and deterministic. */
export function patternHeight(
  pattern: FabricPattern,
  x: number,
  y: number,
): number {
  switch (pattern) {
    case "plain":
      return x % 2 === y % 2 ? 214 : 118;
    case "rib":
      return x % 4 < 2 ? 206 : 126;
    case "pique":
      return (x % 8 < 4) !== (y % 8 < 4) ? 208 : 138;
    case "fleece":
      return Math.round(104 + noise(x, y) * 112);
    case "terry":
      return (x * 3 + y * 5) % 7 < 3 ? 210 : 132;
    case "smooth":
      return 128 + ((x + y) % 2 === 0 ? 8 : -8);
    case "twill":
      return (x + y * 2) % 6 < 3 ? 204 : 130;
  }
}

/**
 * Build the bump texture of one fabric. Deterministic, so the same fabric
 * always produces the same weave; callers own and dispose the result.
 */
export function createFabricBumpTexture(id: FabricId): THREE.DataTexture {
  const profile = fabricProfile(id);
  const pixels = new Uint8Array(
    WEAVE_TEXTURE_SIZE * WEAVE_TEXTURE_SIZE * 4,
  );
  for (let y = 0; y < WEAVE_TEXTURE_SIZE; y += 1) {
    for (let x = 0; x < WEAVE_TEXTURE_SIZE; x += 1) {
      const value = patternHeight(profile.pattern, x, y);
      const offset = (y * WEAVE_TEXTURE_SIZE + x) * 4;
      pixels[offset] = value;
      pixels[offset + 1] = value;
      pixels[offset + 2] = value;
      pixels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(
    pixels,
    WEAVE_TEXTURE_SIZE,
    WEAVE_TEXTURE_SIZE,
  );
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  // The garment's planar UVs are scaled by 70, so one metre spans 70 tiles.
  texture.repeat.set(profile.repeat / 70, profile.repeat / 70);
  texture.needsUpdate = true;
  return texture;
}
