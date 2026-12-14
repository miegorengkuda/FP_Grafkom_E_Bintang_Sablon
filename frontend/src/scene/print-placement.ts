import { zoneById, type ZoneId } from "../data/zones";
import { LEGACY_UV_PER_METRE } from "./uv-density";
import type { UvBounds, UvPoint } from "./uv-panels";

/** Legacy garment UV density in units per metre. */
export const UV_PER_METRE = LEGACY_UV_PER_METRE;

/** Physical artwork edge length at scale 1, in metres. */
export const BODY_PRINT_BASE_METRES = zoneById("front").printBaseMetres;
export const SLEEVE_PRINT_BASE_METRES = zoneById("left").printBaseMetres;

/** Legacy artwork edge length at scale 1, in UV units. */
export const BODY_PRINT_BASE_UV = BODY_PRINT_BASE_METRES * UV_PER_METRE;
export const SLEEVE_PRINT_BASE_UV = SLEEVE_PRINT_BASE_METRES * UV_PER_METRE;

/**
 * Normalized x/y = 1 places the artwork centre on the edge of the zone's UV
 * span. Values outside ±1 are allowed, so a selection can leave the garment
 * entirely; the 2D clipPath and the UV island mask trim the overflow.
 */
export const PLACEMENT_RANGE = 0.5;

export function isSleeveZone(zone: ZoneId): boolean {
  return zone === "left" || zone === "right";
}

export function safeAspect(aspect: number): number {
  return Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
}

export interface PrintFootprintUv {
  readonly width: number;
  readonly height: number;
}

/**
 * Artwork footprint in UV units. The longest edge is derived from the ink base
 * size so a portrait or landscape logo never stretches. The mesh's UV density
 * converts the physical base size into either legacy or normalized UV units.
 */
export function printFootprintUv(
  zone: ZoneId,
  scale: number,
  aspect: number,
  uvPerMetre: number = UV_PER_METRE,
): PrintFootprintUv {
  const density =
    Number.isFinite(uvPerMetre) && uvPerMetre > 0
      ? uvPerMetre
      : UV_PER_METRE;
  const base = zoneById(zone).printBaseMetres * density * scale;
  const ratio = safeAspect(aspect);
  return {
    width: base * Math.min(1, ratio),
    height: base * Math.min(1, 1 / ratio),
  };
}

export interface PrintCenterUv {
  readonly u: number;
  readonly v: number;
}

/**
 * Centre of a placement inside a zone's UV bounds. For the back panel the
 * horizontal axis is mirrored so a positive x always moves the print to the
 * viewer's right, exactly like the 2D artboard.
 */
export function printCenterUv(
  bounds: UvBounds,
  x: number,
  y: number,
  mirrored: boolean,
  anchor?: UvPoint,
): PrintCenterUv {
  const uRange = bounds.uMax - bounds.uMin;
  const vRange = bounds.vMax - bounds.vMin;
  const centerU = anchor?.u ?? (bounds.uMin + bounds.uMax) / 2;
  const centerV = anchor?.v ?? (bounds.vMin + bounds.vMax) / 2;
  return {
    u: centerU + (mirrored ? -1 : 1) * x * PLACEMENT_RANGE * uRange,
    // Baked v runs downward, while the placement y axis points up.
    v: centerV - y * PLACEMENT_RANGE * vRange,
  };
}
