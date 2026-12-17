import * as THREE from "three";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import type { ZoneId } from "../data/zones";

export interface DecalPlacement {
  readonly zone: ZoneId;
  /** Horizontal offset inside the zone, -1 (left) to 1 (right). */
  readonly x: number;
  /** Vertical offset inside the zone, -1 (low) to 1 (high). */
  readonly y: number;
  /** Design scale, 0.4 to 1.45. */
  readonly scale: number;
  /** Clockwise rotation in degrees. */
  readonly rotation: number;
  /** Texture width / height. */
  readonly aspect: number;
  /** Mesh names inside the baked GLB the decal is projected onto. */
  readonly targetMeshes: readonly string[];
}

export interface DecalExtent {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

const SLEEVE_ZONES: ReadonlySet<ZoneId> = new Set(["left", "right"]);

/** Width is capped by the artwork aspect so the print never stretches. */
export function decalSize(
  scale: number,
  aspect: number,
  sleeve: boolean,
): DecalExtent {
  const base = (sleeve ? 0.083 : 0.16) * scale;
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return {
    width: base * Math.min(1, safeAspect),
    height: base * Math.min(1, 1 / safeAspect),
    depth: sleeve ? 0.05 : 0.075,
  };
}

/** Collect every mesh in `root` whose name is in `names`. */
export function collectTargetMeshes(
  root: THREE.Object3D,
  names: readonly string[],
): THREE.Mesh[] {
  const wanted = new Set(names);
  const found: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && wanted.has(object.name)) {
      found.push(object);
    }
  });
  return found;
}

/** Horizontal centre of the mesh vertices within `band` of `y`, in world space. */
function sleeveAxisCenter(
  mesh: THREE.Mesh,
  y: number,
  band: number,
): number | null {
  const position = mesh.geometry.getAttribute("position");
  if (!position) {
    return null;
  }
  const point = new THREE.Vector3();
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    if (Math.abs(point.y - y) >= band) {
      continue;
    }
    if (point.x < low) low = point.x;
    if (point.x > high) high = point.x;
  }
  return Number.isFinite(low) && Number.isFinite(high) ? (low + high) / 2 : null;
}

/**
 * Project one design onto the print-zone meshes of a prepared garment.
 *
 * The result is one DecalGeometry per target mesh. The decal is anchored in
 * world space from the bounding box of the target meshes, so it stays attached
 * to the final-size geometry and never relies on runtime garment scaling.
 */
export function projectDecals(
  root: THREE.Object3D,
  placement: DecalPlacement,
): THREE.BufferGeometry[] {
  root.updateWorldMatrix(true, true);
  const targets = collectTargetMeshes(root, placement.targetMeshes);
  if (targets.length === 0) {
    return [];
  }

  const bounds = new THREE.Box3();
  for (const target of targets) {
    bounds.expandByObject(target);
  }
  const extent = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  const sleeve = SLEEVE_ZONES.has(placement.zone);
  const back = placement.zone === "back";
  const side = back ? -1 : 1;

  const y = center.y + extent.y * ((sleeve ? 0 : 0.18) + placement.y * 0.22);
  let x = center.x;
  if (sleeve) {
    const sleeveCenter = targets[0]
      ? sleeveAxisCenter(targets[0], y, extent.y * 0.11)
      : null;
    if (sleeveCenter !== null) {
      x = sleeveCenter;
    }
  }
  x += side * placement.x * extent.x * (sleeve ? 0.1 : 0.25);

  const origin = back
    ? new THREE.Vector3(x, y, bounds.min.z - 1)
    : new THREE.Vector3(x, y, bounds.max.z + 1);
  const direction = new THREE.Vector3(0, 0, back ? 1 : -1);
  const hit = new THREE.Raycaster(origin, direction).intersectObjects(
    targets,
    false,
  )[0];

  const orientation = new THREE.Euler(
    0,
    back ? Math.PI : 0,
    THREE.MathUtils.degToRad(placement.rotation),
    "YXZ",
  );
  const { width, height, depth } = decalSize(
    placement.scale,
    placement.aspect,
    sleeve,
  );
  // Split-front garments (polo, coach jacket) leave a slit at x = 0. When the
  // ray slips through it, fall back to a projector sitting on the surface so
  // the design still lands on both panels instead of vanishing.
  const anchor = hit
    ? hit.point
    : new THREE.Vector3(x, y, (back ? bounds.min.z - depth / 2 : bounds.max.z + depth / 2));
  const size = new THREE.Vector3(width, height, depth);

  return targets.map(
    (mesh) => new DecalGeometry(mesh, anchor, orientation, size),
  );
}
