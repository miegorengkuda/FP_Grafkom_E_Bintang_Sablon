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

/** Production sheet tier selected from the physical artwork footprint. */
export type PrintSizeTier = "Logo" | "A4" | "A3";

/** Exact physical dimensions of one artwork footprint, in centimetres. */
export interface PhysicalPrintDimensions {
  readonly widthCm: number;
  readonly heightCm: number;
}

/** A4 and A3 limits in centimetres, with the short edge listed first. */
export const A4_PRINT_LIMITS_CM = { short: 21, long: 29.7 } as const;
export const A3_PRINT_LIMITS_CM = { short: 29.7, long: 42 } as const;

/**
 * Calculate the physical artwork footprint. The zone's longest edge at scale
 * one is the physical base, so a landscape or portrait image keeps its aspect
 * ratio without being stretched.
 */
export function calculatePhysicalPrintDimensions(
  zone: ZoneId,
  scale: number,
  aspect: number,
): PhysicalPrintDimensions {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const longestEdgeCm = zoneById(zone).printBaseMetres * 100 * safeScale;
  const ratio = safeAspect(aspect);
  return {
    widthCm: longestEdgeCm * Math.min(1, ratio),
    heightCm: longestEdgeCm * Math.min(1, 1 / ratio),
  };
}

/** Alias with a shorter name for production-spec callers. */
export const physicalPrintDimensions = calculatePhysicalPrintDimensions;
/** Alias used by print-spec builders. */
export const calculatePrintDimensions = calculatePhysicalPrintDimensions;

/**
 * Map a physical footprint to its production size tier. A3 is the largest tier
 * exposed by the studio, so oversized artwork is conservatively labelled A3.
 */
export function classifyPrintSizeTier(
  widthCm: number,
  heightCm: number,
): PrintSizeTier {
  const width = Number.isFinite(widthCm) && widthCm > 0 ? widthCm : 0;
  const height = Number.isFinite(heightCm) && heightCm > 0 ? heightCm : 0;
  const shortEdge = Math.min(width, height);
  const longEdge = Math.max(width, height);
  if (longEdge <= 12) {
    return "Logo";
  }
  if (
    shortEdge <= A4_PRINT_LIMITS_CM.short &&
    longEdge <= A4_PRINT_LIMITS_CM.long
  ) {
    return "A4";
  }
  return "A3";
}

/** Classify a footprint object in one call. */
export function printSizeTierForDimensions(
  dimensions: PhysicalPrintDimensions,
): PrintSizeTier {
  return classifyPrintSizeTier(dimensions.widthCm, dimensions.heightCm);
}

/** Alias for production-spec callers. */
export const getPrintSizeTier = classifyPrintSizeTier;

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
