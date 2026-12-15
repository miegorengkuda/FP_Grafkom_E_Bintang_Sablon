import type * as THREE from "three";

/** Objects carrying this flag are hidden while a production mockup is captured. */
export const MOCKUP_EXCLUDED_OBJECT_FLAG = "bintang.excludeFromMockup";

/** Minimum output edge targeted for a saved production mockup. */
export const MOCKUP_CAPTURE_MIN_EDGE_PX = 1_600;

/** Upper bound used when increasing the renderer pixel ratio for a capture. */
export const MOCKUP_CAPTURE_MAX_PIXEL_RATIO = 4;

/**
 * Choose a pixel ratio that produces a sufficiently detailed mockup without
 * creating an unnecessarily large canvas. The renderer's current ratio is
 * never reduced.
 */
export function mockupCapturePixelRatio(
  currentRatio: number,
  logicalWidth: number,
  logicalHeight: number,
): number {
  const current =
    Number.isFinite(currentRatio) && currentRatio > 0 ? currentRatio : 1;
  const width =
    Number.isFinite(logicalWidth) && logicalWidth > 0 ? logicalWidth : 1;
  const height =
    Number.isFinite(logicalHeight) && logicalHeight > 0 ? logicalHeight : 1;
  const shortestEdge = Math.min(width, height);
  const requestedRatio = MOCKUP_CAPTURE_MIN_EDGE_PX / shortestEdge;
  const limitedRatio = Math.min(
    MOCKUP_CAPTURE_MAX_PIXEL_RATIO,
    Math.max(1, requestedRatio),
  );
  return Math.max(current, limitedRatio);
}

/**
 * Hide objects explicitly excluded from mockups and return a restoration
 * callback. Lighting and the garment itself remain untouched.
 */
export function hideMockupExcludedObjects(
  scene: THREE.Object3D,
): () => void {
  const hidden: Array<{
    readonly object: THREE.Object3D;
    readonly visible: boolean;
  }> = [];
  scene.traverse((object) => {
    if (object.userData[MOCKUP_EXCLUDED_OBJECT_FLAG] === true) {
      hidden.push({ object, visible: object.visible });
      object.visible = false;
    }
  });
  return () => {
    for (const entry of hidden) {
      entry.object.visible = entry.visible;
    }
  };
}
