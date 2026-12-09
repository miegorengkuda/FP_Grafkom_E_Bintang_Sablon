import * as THREE from "three";

/** Bounds used by the M5 asset manifest and sizing tests. */
export interface Bounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

/** Find the single mesh guaranteed by the M5 delivery contract. */
export function singleMesh(scene: THREE.Object3D, label: string): THREE.Mesh {
  const meshes: THREE.Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      meshes.push(object);
    }
  });
  if (meshes.length !== 1) {
    throw new Error(`${label} must contain exactly one mesh; found ${meshes.length}`);
  }
  return meshes[0] as THREE.Mesh;
}

/** The one printable material guaranteed by each M5 mesh. */
export function singleMaterial(mesh: THREE.Mesh): THREE.Material {
  if (Array.isArray(mesh.material)) {
    throw new Error("M5 environment assets must have exactly one material");
  }
  return mesh.material;
}

/**
 * Clone a cached GLB scene and configure shadow flags. Geometry and materials
 * are shared with the Three.js cache; only the Object3D hierarchy is cloned.
 */
export function cloneForScene(
  source: THREE.Object3D,
  { castShadow = true, receiveShadow = true }: {
    readonly castShadow?: boolean;
    readonly receiveShadow?: boolean;
  } = {},
): THREE.Object3D {
  const clone = source.clone(true);
  clone.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    object.castShadow = castShadow;
    object.receiveShadow = receiveShadow;
  });
  return clone;
}

/** Axis-aligned bounds in local GLB coordinates. */
export function localBounds(scene: THREE.Object3D): Bounds {
  const box = new THREE.Box3().setFromObject(scene);
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
  };
}
