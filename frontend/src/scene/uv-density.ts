import type * as THREE from "three";

/**
 * UV density used by the legacy baked garments. Their UVs are stored in 10 cm
 * units, so one UV unit represents 0.1 m of fabric.
 */
export const LEGACY_UV_PER_METRE = 10;

/**
 * Read the physical UV density exported with a normalized garment mesh.
 * Assets without the metadata keep the legacy 10-units-per-metre layout.
 */
export function uvPerMetreForMesh(mesh: THREE.Mesh): number {
  const exported: unknown = mesh.userData["uvPerMetre"];
  if (
    typeof exported === "number" &&
    Number.isFinite(exported) &&
    exported > 0
  ) {
    return exported;
  }
  return LEGACY_UV_PER_METRE;
}

/**
 * Number of 10 cm fabric tiles that fit in one UV unit. A normalized mesh
 * needs more repeats than a legacy mesh to keep the same physical weave size.
 */
export function fabricTextureRepeat(uvPerMetre: number): number {
  const density =
    Number.isFinite(uvPerMetre) && uvPerMetre > 0
      ? uvPerMetre
      : LEGACY_UV_PER_METRE;
  return LEGACY_UV_PER_METRE / density;
}
