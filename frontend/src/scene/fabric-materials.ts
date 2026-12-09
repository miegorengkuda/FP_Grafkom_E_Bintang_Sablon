import * as THREE from "three";
import { FABRIC_IDS, type FabricId } from "../data/fabrics";

/** Scene-level material response layered on the frozen fabric contract. */
export interface FabricMaterialProfile {
  readonly metalness: number;
  /** Tangent-space normal strength. Higher values expose coarser yarns. */
  readonly normalScale: number;
}

export const FABRIC_MATERIALS: Readonly<Record<FabricId, FabricMaterialProfile>> =
  {
    "cotton-combed": { metalness: 0, normalScale: 0.38 },
    jersey: { metalness: 0, normalScale: 0.46 },
    "lacoste-pique": { metalness: 0, normalScale: 0.7 },
    fleece: { metalness: 0, normalScale: 0.78 },
    "baby-terry": { metalness: 0, normalScale: 0.68 },
    polyester: { metalness: 0.12, normalScale: 0.2 },
    "drill-taslan": { metalness: 0.02, normalScale: 0.56 },
  };

export interface FabricTexturePaths {
  /** sRGB albedo/weave map. */
  readonly map: string;
  /** Linear tangent-space normal map (OpenGL +Y). */
  readonly normal: string;
  /** Linear roughness map. */
  readonly roughness: string;
}

export interface FabricTextureSet {
  readonly map: THREE.Texture;
  readonly normal: THREE.Texture;
  readonly roughness: THREE.Texture;
}

/**
 * Public paths of the baked 10 cm periodic tile. Mesh UVs are stored in
 * 10 cm units by `scripts/make_garments.py`, so texture repeat stays at 1.
 */
export function fabricTexturePaths(id: FabricId): FabricTexturePaths {
  if (!FABRIC_IDS.includes(id)) {
    throw new Error(`Unknown fabric id: ${id}`);
  }
  return {
    map: `/textures/${id}/map.png`,
    normal: `/textures/${id}/normal.png`,
    roughness: `/textures/${id}/roughness.png`,
  };
}

export function fabricProfile(id: FabricId): FabricMaterialProfile {
  const profile = FABRIC_MATERIALS[id];
  if (!profile) {
    throw new Error(`Unknown fabric id: ${id}`);
  }
  return profile;
}

function textureTriplet(
  textures: readonly THREE.Texture[],
): [THREE.Texture, THREE.Texture, THREE.Texture] {
  const [map, normal, roughness] = textures;
  if (!map || !normal || !roughness || textures.length !== 3) {
    throw new Error("Expected map, normal and roughness textures");
  }
  return [map, normal, roughness];
}

/** Validate and group the three maps for one fabric. */
export function fabricTextureSet(
  textures: readonly THREE.Texture[],
): FabricTextureSet {
  const [map, normal, roughness] = textureTriplet(textures);
  return { map, normal, roughness };
}

/**
 * Configure textures for a tiled fabric material. The texture cache belongs
 * to the loader, so callers must not dispose these maps on unmount.
 */
export function configureFabricTextureSet(
  textures: readonly THREE.Texture[],
): void {
  const [map, normal, roughness] = textureTriplet(textures);
  map.colorSpace = THREE.SRGBColorSpace;
  normal.colorSpace = THREE.NoColorSpace;
  roughness.colorSpace = THREE.NoColorSpace;

  for (const texture of [map, normal, roughness]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.anisotropy = 8;
    texture.needsUpdate = true;
  }
}
