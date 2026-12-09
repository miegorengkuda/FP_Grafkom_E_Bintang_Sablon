import { measurementsFor, type ProductId } from "../data/products";
import type { SizeId } from "../data/sizes";

export interface MannequinFit {
  /** Horizontal torso scale, relative to the product's medium base. */
  readonly width: number;
  /** Front-to-back torso scale. Torsos widen faster than they deepen. */
  readonly depth: number;
  /** Vertical scale is subtle; garment charts vary more in width than height. */
  readonly height: number;
  /** Chest difference from the medium base, in centimetres. */
  readonly chestDeltaCm: number;
  /** Conservative warning for poses that need manual clipping inspection. */
  readonly clippingRisk: "low" | "watch";
}

const MIN_WIDTH = 0.86;
const MAX_WIDTH = 1.16;
const WATCH_THRESHOLD = 1.1;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Derive a neutral bust-form scale from the garment chart. This deliberately
 * ignores product ease: S-to-XXL must scale consistently even though hoodies
 * are cut wider than T-shirts.
 */
export function mannequinFitFor(
  productId: ProductId,
  sizeId: SizeId,
): MannequinFit {
  const chest = measurementsFor(productId, sizeId).chestCm;
  const referenceChest = measurementsFor(productId, "M").chestCm;
  const rawWidth = chest / referenceChest;
  const width = clamp(rawWidth, MIN_WIDTH, MAX_WIDTH);
  const delta = width - 1;

  return {
    width,
    depth: 1 + delta * 0.6,
    height: 1 + delta * 0.35,
    chestDeltaCm: chest - referenceChest,
    clippingRisk: width >= WATCH_THRESHOLD ? "watch" : "low",
  };
}
