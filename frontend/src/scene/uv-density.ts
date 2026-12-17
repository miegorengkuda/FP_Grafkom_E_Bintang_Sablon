import * as THREE from "three";

/**
 * Fallback density for meshes whose UV scale cannot be derived from their
 * geometry. Legacy planar garments store 10 UV units per metre.
 */
export const LEGACY_UV_PER_METRE = 10;

const MAX_INFERENCE_SAMPLES = 4096;
const MIN_INFERRED_DENSITY = 1e-4;
const MAX_INFERRED_DENSITY = 1000;

const INFERRED_DENSITIES = new WeakMap<THREE.Mesh, number>();

/** Solve a possibly rank-deficient 3x3 least-squares system. */
function leastSquaresCoefficients(
  covariance: readonly (readonly number[])[],
  rightHandSide: readonly number[],
): THREE.Vector3 | null {
  const scale = Math.max(
    Math.abs(covariance[0]?.[0] ?? 0) +
      Math.abs(covariance[0]?.[1] ?? 0) +
      Math.abs(covariance[0]?.[2] ?? 0),
    Math.abs(covariance[1]?.[0] ?? 0) +
      Math.abs(covariance[1]?.[1] ?? 0) +
      Math.abs(covariance[1]?.[2] ?? 0),
    Math.abs(covariance[2]?.[0] ?? 0) +
      Math.abs(covariance[2]?.[1] ?? 0) +
      Math.abs(covariance[2]?.[2] ?? 0),
  );
  if (!Number.isFinite(scale) || scale <= 1e-12) {
    return null;
  }

  // A tiny ridge keeps planar meshes invertible while leaving the physical
  // fit effectively unchanged for the three-dimensional garment shells.
  const ridge = scale * 1e-10;
  const matrix = new THREE.Matrix3().set(
    (covariance[0]?.[0] ?? 0) + ridge,
    covariance[0]?.[1] ?? 0,
    covariance[0]?.[2] ?? 0,
    covariance[1]?.[0] ?? 0,
    (covariance[1]?.[1] ?? 0) + ridge,
    covariance[1]?.[2] ?? 0,
    covariance[2]?.[0] ?? 0,
    covariance[2]?.[1] ?? 0,
    (covariance[2]?.[2] ?? 0) + ridge,
  );
  if (Math.abs(matrix.determinant()) <= 1e-18) {
    return null;
  }
  matrix.invert();
  return new THREE.Vector3(
    rightHandSide[0] ?? 0,
    rightHandSide[1] ?? 0,
    rightHandSide[2] ?? 0,
  ).applyMatrix3(matrix);
}

/**
 * Infer UV units per metre from the affine relationship between mesh
 * positions and UV coordinates.
 *
 * Blender exports do not always retain glTF custom properties, so the runtime
 * cannot depend on `uvPerMetre` being present. The garment UV contract uses v
 * for the longitudinal axis; the magnitude of its affine gradient recovers the
 * physical UV scale without assuming that every island fills the 0-1 range.
 */
function inferUvPerMetre(mesh: THREE.Mesh): number | null {
  const position = mesh.geometry.getAttribute("position");
  const uv = mesh.geometry.getAttribute("uv");
  if (!position || !uv) {
    return null;
  }

  const count = Math.min(position.count, uv.count);
  if (count < 3) {
    return null;
  }

  const sampleCount = Math.min(count, MAX_INFERENCE_SAMPLES);
  const positions = new Float64Array(sampleCount * 3);
  const verticalCoordinates = new Float64Array(sampleCount);
  let centerX = 0;
  let centerY = 0;
  let centerZ = 0;
  let centerV = 0;

  for (let sample = 0; sample < sampleCount; sample += 1) {
    const source = Math.min(
      count - 1,
      Math.floor((sample * count) / sampleCount),
    );
    const positionOffset = sample * 3;
    const x = position.getX(source);
    const y = position.getY(source);
    const z = position.getZ(source);
    const v = uv.getY(source);
    positions[positionOffset] = x;
    positions[positionOffset + 1] = y;
    positions[positionOffset + 2] = z;
    verticalCoordinates[sample] = v;
    centerX += x;
    centerY += y;
    centerZ += z;
    centerV += v;
  }

  centerX /= sampleCount;
  centerY /= sampleCount;
  centerZ /= sampleCount;
  centerV /= sampleCount;

  const covariance: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const crossV: [number, number, number] = [0, 0, 0];

  for (let sample = 0; sample < sampleCount; sample += 1) {
    const positionOffset = sample * 3;
    const dx = (positions[positionOffset] ?? 0) - centerX;
    const dy = (positions[positionOffset + 1] ?? 0) - centerY;
    const dz = (positions[positionOffset + 2] ?? 0) - centerZ;
    const dv = (verticalCoordinates[sample] ?? 0) - centerV;

    covariance[0][0] += dx * dx;
    covariance[0][1] += dx * dy;
    covariance[0][2] += dx * dz;
    covariance[1][0] += dy * dx;
    covariance[1][1] += dy * dy;
    covariance[1][2] += dy * dz;
    covariance[2][0] += dz * dx;
    covariance[2][1] += dz * dy;
    covariance[2][2] += dz * dz;
    crossV[0] += dx * dv;
    crossV[1] += dy * dv;
    crossV[2] += dz * dv;
  }

  const coefficients = leastSquaresCoefficients(covariance, crossV);
  if (!coefficients) {
    return null;
  }
  const density = coefficients.length();

  if (
    !Number.isFinite(density) ||
    density < MIN_INFERRED_DENSITY ||
    density > MAX_INFERRED_DENSITY
  ) {
    return null;
  }
  return density;
}

/** Read density metadata from the mesh or one of its exported parent nodes. */
function exportedUvPerMetre(mesh: THREE.Mesh): number | null {
  for (
    let object: THREE.Object3D | null = mesh;
    object;
    object = object.parent
  ) {
    const exported: unknown = object.userData["uvPerMetre"];
    if (
      typeof exported === "number" &&
      Number.isFinite(exported) &&
      exported > 0
    ) {
      return exported;
    }
  }
  return null;
}

/**
 * Read the physical UV density exported with a garment mesh. When a Blender
 * export omits that custom property, derive it from the mesh's real geometry
 * and UV coordinates instead of falling back to a 10x-too-dense layout.
 */
export function uvPerMetreForMesh(mesh: THREE.Mesh): number {
  const exported = exportedUvPerMetre(mesh);
  if (exported !== null) {
    return exported;
  }

  const cached = INFERRED_DENSITIES.get(mesh);
  if (cached !== undefined) {
    return cached;
  }
  const inferred = inferUvPerMetre(mesh) ?? LEGACY_UV_PER_METRE;
  INFERRED_DENSITIES.set(mesh, inferred);
  return inferred;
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
