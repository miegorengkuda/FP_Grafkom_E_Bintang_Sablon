import * as THREE from "three";
import { modelAssetFor } from "../data/models";
import { fabricById, type FabricId } from "../data/fabrics";
import { colorById, type ColorId } from "../data/colors";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { fabricProfile, type FabricTextureSet } from "./fabric-materials";

/** Mesh names that keep their own material instead of the garment colour. */
const UN_TINTED_MESHES: ReadonlySet<string> = new Set([
  "buttons",
  "pocket_slit",
]);

/** Public URL of the baked GLB for a product/size pair. */
export function garmentUrl(productId: ProductId, sizeId: SizeId): string {
  return modelAssetFor(productId, sizeId).path;
}

export interface PreparedGarment {
  /** Cloned scene graph safe for this component instance to own and dispose. */
  readonly root: THREE.Object3D;
  /** Disposal hook for every geometry and material created here. */
  readonly dispose: () => void;
}

/**
 * Clone a loaded GLB scene, guaranteeing every mesh carries an owned
 * geometry, its own material, vertex normals and UVs. The source scene is
 * never mutated and garment sizes are never scaled at runtime: the GLB baked
 * for the selected size is used as-is.
 */
export function prepareGarment(source: THREE.Object3D): PreparedGarment {
  const root = source.clone(true);
  const disposables: Array<{ dispose: () => void }> = [];

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    const geometry = object.geometry.clone();
    if (!geometry.getAttribute("normal")) {
      geometry.computeVertexNormals();
    }
    if (!geometry.getAttribute("uv")) {
      geometry.setAttribute("uv", planarUvs(geometry));
    }
    object.geometry = geometry;
    disposables.push(geometry);

    const sourceMaterial = Array.isArray(object.material)
      ? object.material[0]
      : object.material;
    const material =
      sourceMaterial instanceof THREE.MeshStandardMaterial
        ? sourceMaterial.clone()
        : new THREE.MeshStandardMaterial({ color: "#ffffff" });
    object.material = material;
    disposables.push(material);
    object.castShadow = true;
  });

  return {
    root,
    dispose: () => {
      for (const disposable of disposables) {
        disposable.dispose();
      }
    },
  };
}

export interface FabricFinish {
  readonly colorId: ColorId;
  readonly fabricId: FabricId;
  /** baked albedo, normal and roughness maps for this fabric. */
  readonly textures: FabricTextureSet;
}

/**
 * Apply garment colour and the fabric's material response. Roughness comes
 * from the frozen fabric contract and is modulated by the baked roughness map.
 */
export function applyFabricFinish(
  root: THREE.Object3D,
  { colorId, fabricId, textures }: FabricFinish,
): void {
  const fabric = fabricById(fabricId);
  const profile = fabricProfile(fabricId);
  const hex = colorById(colorId).hex;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    const material = object.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) {
      return;
    }
    if (UN_TINTED_MESHES.has(object.name)) {
      return;
    }
    material.color.set(hex);
    material.map = textures.map;
    material.normalMap = textures.normal;
    material.roughnessMap = textures.roughness;
    material.normalScale.setScalar(profile.normalScale);
    material.roughness = fabric.roughness;
    material.metalness = profile.metalness;
    material.bumpMap = null;
    material.needsUpdate = true;
  });
}

/**
 * Planar UVs projected from the garment's silhouette. Used only when the GLB
 * has no UVs of its own so the weave bump map has something to sample.
 */
function planarUvs(geometry: THREE.BufferGeometry): THREE.BufferAttribute {
  const position = geometry.getAttribute("position");
  const count = position.count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    uv[i * 2] = position.getX(i) * 70;
    uv[i * 2 + 1] = position.getY(i) * 70;
  }
  return new THREE.BufferAttribute(uv, 2);
}
