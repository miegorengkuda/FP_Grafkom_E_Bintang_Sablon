/** Renderer limits shared by the canvas and the tests. */
export const MAX_DEVICE_PIXEL_RATIO = 1.6;

/** Range accepted by the R3F `dpr` prop: never below 1, never above the cap. */
export const DEVICE_PIXEL_RATIO_RANGE: [number, number] = [
  1,
  MAX_DEVICE_PIXEL_RATIO,
];

/**
 * Clamp a reported device pixel ratio so a 3x phone screen does not render
 * nine times the pixels of a desktop canvas. Keeps the ratio finite.
 */
export function cappedDpr(
  ratio: number,
  max: number = MAX_DEVICE_PIXEL_RATIO,
): number {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return 1;
  }
  return Math.min(Math.max(ratio, 1), max);
}
