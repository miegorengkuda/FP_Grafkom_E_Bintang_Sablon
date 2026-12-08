import type { ProductId } from "../data/products";

export type CameraView = "front" | "back";

const BASE_DISTANCE: Readonly<Record<ProductId, number>> = {
  tshirt: 1.44,
  jersey: 1.44,
  polo: 1.44,
  "crew-neck": 1.55,
  hoodie: 1.66,
  "coach-jacket": 1.6,
};

/** Chest target height for the orbit target, per garment family. */
export function cameraTargetY(productId: ProductId): number {
  return productId === "hoodie" ? 0.12 : 0;
}

/**
 * Front/back camera distance. Pulls back on narrow canvases so the garment
 * fits vertically on phones without clipping.
 */
export function cameraDistance(productId: ProductId, aspect: number): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return (BASE_DISTANCE[productId] ?? 1.44) * Math.max(1, 1.15 / safeAspect);
}
