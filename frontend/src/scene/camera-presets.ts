import type { ProductId } from "../data/products";

export type CameraView = "front" | "back" | "left" | "right";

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

export interface CameraPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Resolve a deterministic camera position around the garment target. Side
 * views sit on the x axis, while front and back sit on the z axis.
 */
export function cameraPositionForView(
  view: CameraView,
  productId: ProductId,
  aspect: number,
): CameraPosition {
  const targetY = cameraTargetY(productId);
  const distance = cameraDistance(productId, aspect);
  switch (view) {
    case "back":
      return { x: 0, y: targetY + 0.03, z: -distance };
    case "left":
      return { x: -distance, y: targetY + 0.03, z: 0 };
    case "right":
      return { x: distance, y: targetY + 0.03, z: 0 };
    case "front":
      return { x: 0, y: targetY + 0.03, z: distance };
  }
}

/** Alias for snapshot and test callers. */
export const cameraPosition = cameraPositionForView;
