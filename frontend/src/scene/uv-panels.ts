import * as THREE from "three";
import { zoneMeshNames } from "../data/models";
import type { ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";
import { ZONE_IDS, type ZoneId } from "../data/zones";
import { uvPerMetreForMesh } from "./uv-density";

/** One point of a baked GLB UV island, in the mesh's own UV units. */
export interface UvPoint {
  readonly u: number;
  readonly v: number;
}

/** Axis-aligned UV bounds of a printable garment zone. */
export interface UvBounds {
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
}

/** Boundary information derived from a zone's real GLB UVs. */
export interface UvPanel {
  readonly zone: ZoneId;
  readonly bounds: UvBounds;
  /** Physical UV density of this zone, in UV units per metre. */
  readonly uvPerMetre: number;
  /**
   * One or more closed outlines. Body panels use their real boundary loop;
   * sleeve tubes fall back to the convex hull of their boundary vertices.
   */
  readonly outline: readonly (readonly UvPoint[])[];
  /** True for the back zone, whose UV frame reads right-to-left on screen. */
  readonly mirrored: boolean;
  /** Which source produced the displayed outline. */
  readonly derived: "boundary" | "hull";
}

export interface GarmentPanels {
  readonly productId: ProductId;
  readonly sizeId: SizeId;
  readonly panels: Readonly<Partial<Record<ZoneId, UvPanel>>>;
}

interface Edge {
  readonly a: number;
  readonly b: number;
}

const PANEL_STORE = new Map<string, GarmentPanels>();
const PANEL_LISTENERS = new Map<string, Set<() => void>>();

function storeKey(productId: ProductId, sizeId: SizeId): string {
  return `${productId}:${sizeId}`;
}

/** Collect the meshes a print zone is baked into. */
export function collectZoneMeshes(
  root: THREE.Object3D,
  productId: ProductId,
  zone: ZoneId,
): THREE.Mesh[] {
  const wanted = new Set(zoneMeshNames(productId, zone));
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && wanted.has(object.name)) {
      meshes.push(object);
    }
  });
  return meshes;
}

type UvAttribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

function uvPoint(attribute: UvAttribute, index: number): UvPoint {
  return { u: attribute.getX(index), v: attribute.getY(index) };
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Open edges of a mesh, chained into ordered UV loops. A boundary edge is an
 * edge used by exactly one triangle, which is exactly how the baked garment
 * panels expose their seams, neckline and sleeve openings.
 */
function boundaryLoops(mesh: THREE.Mesh): UvPoint[][] {
  const geometry = mesh.geometry;
  const uv = geometry.getAttribute("uv");
  if (!uv) {
    return [];
  }

  const index = geometry.getIndex();
  const counts = new Map<string, number>();
  const edges = new Map<string, Edge>();
  const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(uv.count / 3);

  const addEdge = (rawA: number, rawB: number) => {
    const a = Math.min(rawA, rawB);
    const b = Math.max(rawA, rawB);
    const key = `${a}:${b}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!edges.has(key)) {
      edges.set(key, { a, b });
    }
  };

  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const offset = triangle * 3;
    const a = index ? index.getX(offset) : offset;
    const b = index ? index.getX(offset + 1) : offset + 1;
    const c = index ? index.getX(offset + 2) : offset + 2;
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  const adjacency = new Map<number, number[]>();
  const openEdges: Edge[] = [];
  for (const [key, count] of counts) {
    if (count !== 1) {
      continue;
    }
    const edge = edges.get(key);
    if (!edge) {
      continue;
    }
    openEdges.push(edge);
    const fromA = adjacency.get(edge.a) ?? [];
    fromA.push(edge.b);
    adjacency.set(edge.a, fromA);
    const fromB = adjacency.get(edge.b) ?? [];
    fromB.push(edge.a);
    adjacency.set(edge.b, fromB);
  }

  const visited = new Set<string>();
  const loops: UvPoint[][] = [];

  for (const edge of openEdges) {
    const startKey = `${edge.a}:${edge.b}`;
    if (visited.has(startKey)) {
      continue;
    }
    visited.add(startKey);

    const indices = [edge.a, edge.b];
    let previous = edge.a;
    let current = edge.b;

    while (current !== edge.a) {
      const candidates = adjacency.get(current) ?? [];
      let next: number | null = null;
      for (const candidate of candidates) {
        if (candidate === previous) {
          continue;
        }
        const key = edgeKey(current, candidate);
        if (!visited.has(key)) {
          visited.add(key);
          next = candidate;
          break;
        }
      }
      if (next === null) {
        break;
      }
      indices.push(next);
      previous = current;
      current = next;
    }

    if (indices.length >= 3) {
      loops.push(indices.map((indexValue) => uvPoint(uv, indexValue)));
    }
  }

  return loops;
}

function polygonArea(points: readonly UvPoint[]): number {
  if (points.length < 3) {
    return 0;
  }
  let twice = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    if (!current || !next) {
      continue;
    }
    twice += current.u * next.v - next.u * current.v;
  }
  return Math.abs(twice) / 2;
}

function cross(origin: UvPoint, a: UvPoint, b: UvPoint): number {
  return (a.u - origin.u) * (b.v - origin.v) - (a.v - origin.v) * (b.u - origin.u);
}

/** Monotonic-chain convex hull, used for sleeve tubes whose UVs self-overlap. */
function convexHull(points: readonly UvPoint[]): UvPoint[] {
  if (points.length < 3) {
    return [];
  }
  const sorted = points
    .slice()
    .sort((a, b) => (a.u === b.u ? a.v - b.v : a.u - b.u));
  const unique: UvPoint[] = [];
  for (const point of sorted) {
    const last = unique[unique.length - 1];
    if (!last || last.u !== point.u || last.v !== point.v) {
      unique.push(point);
    }
  }
  if (unique.length < 3) {
    return [];
  }

  const lower: UvPoint[] = [];
  for (const point of unique) {
    while (lower.length >= 2) {
      const second = lower[lower.length - 2];
      const first = lower[lower.length - 1];
      if (!second || !first || cross(second, first, point) > 0) {
        break;
      }
      lower.pop();
    }
    lower.push(point);
  }

  const upper: UvPoint[] = [];
  for (let index = unique.length - 1; index >= 0; index -= 1) {
    const point = unique[index];
    if (!point) {
      continue;
    }
    while (upper.length >= 2) {
      const second = upper[upper.length - 2];
      const first = upper[upper.length - 1];
      if (!second || !first || cross(second, first, point) > 0) {
        break;
      }
      upper.pop();
    }
    upper.push(point);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function boundsForMeshes(meshes: readonly THREE.Mesh[]): UvBounds | null {
  let uMin = Number.POSITIVE_INFINITY;
  let uMax = Number.NEGATIVE_INFINITY;
  let vMin = Number.POSITIVE_INFINITY;
  let vMax = Number.NEGATIVE_INFINITY;
  let found = false;

  for (const mesh of meshes) {
    const uv = mesh.geometry.getAttribute("uv");
    if (!uv) {
      continue;
    }
    found = true;
    for (let index = 0; index < uv.count; index += 1) {
      const u = uv.getX(index);
      const v = uv.getY(index);
      uMin = Math.min(uMin, u);
      uMax = Math.max(uMax, u);
      vMin = Math.min(vMin, v);
      vMax = Math.max(vMax, v);
    }
  }

  if (!found || uMax <= uMin || vMax <= vMin) {
    return null;
  }
  return { uMin, uMax, vMin, vMax };
}

/**
 * Build the UV panel of one print zone. Each baked zone is a separate mesh, so
 * its boundary is a clean island. Sleeves are tubes: their two boundary rings
 * do not describe the projected silhouette, so their hull is used instead.
 */
export function buildZonePanel(
  root: THREE.Object3D,
  productId: ProductId,
  zone: ZoneId,
): UvPanel | null {
  const meshes = collectZoneMeshes(root, productId, zone);
  const bounds = boundsForMeshes(meshes);
  if (!bounds) {
    return null;
  }

  const outline: UvPoint[][] = [];
  let usedHull = false;

  for (const mesh of meshes) {
    const loops = boundaryLoops(mesh);
    const hull = convexHull(loops.flat());
    const hullArea = polygonArea(hull);
    const significant = loops.filter(
      (loop) => hullArea > 0 && polygonArea(loop) / hullArea >= 0.5,
    );

    if (significant.length > 0) {
      outline.push(...significant);
    } else if (hull.length >= 3) {
      outline.push(hull);
      usedHull = true;
    }
  }

  if (outline.length === 0) {
    return null;
  }

  const uvPerMetre =
    meshes.reduce(
      (total, mesh) => total + uvPerMetreForMesh(mesh),
      0,
    ) / meshes.length;

  return {
    zone,
    bounds,
    uvPerMetre,
    outline,
    mirrored: zone === "back",
    derived: usedHull ? "hull" : "boundary",
  };
}

/** Build every printable panel for a prepared garment instance. */
export function buildGarmentPanels(
  root: THREE.Object3D,
  productId: ProductId,
  sizeId: SizeId,
): GarmentPanels {
  const panels: Partial<Record<ZoneId, UvPanel>> = {};
  for (const zone of ZONE_IDS) {
    const panel = buildZonePanel(root, productId, zone);
    if (panel) {
      panels[zone] = panel;
    }
  }
  return { productId, sizeId, panels };
}

/**
 * Publish freshly loaded panels so the 2D editor can replace its fallback
 * silhouette. Entries are cached per product/size and never reference scene
 * objects, so a later model switch cannot dispose them from under the UI.
 */
export function registerGarmentPanels(panels: GarmentPanels): void {
  const key = storeKey(panels.productId, panels.sizeId);
  PANEL_STORE.set(key, panels);
  const listeners = PANEL_LISTENERS.get(key);
  if (!listeners) {
    return;
  }
  for (const listener of listeners) {
    listener();
  }
}

export function getGarmentPanels(
  productId: ProductId,
  sizeId: SizeId,
): GarmentPanels | null {
  return PANEL_STORE.get(storeKey(productId, sizeId)) ?? null;
}

export function subscribeGarmentPanels(
  productId: ProductId,
  sizeId: SizeId,
  listener: () => void,
): () => void {
  const key = storeKey(productId, sizeId);
  const listeners = PANEL_LISTENERS.get(key) ?? new Set<() => void>();
  listeners.add(listener);
  PANEL_LISTENERS.set(key, listeners);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      PANEL_LISTENERS.delete(key);
    }
  };
}
