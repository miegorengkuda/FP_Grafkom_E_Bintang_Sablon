import { ARTWORK_MAX_EDGE } from "./upload";

/** Longest edge of a cart thumbnail captured from the 3D canvas. */
export const THUMBNAIL_MAX_EDGE = 280;

function drawToDataUrl(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxEdge: number,
  type: string,
  quality: number,
): string {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D tidak tersedia.");
  }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, quality);
}

/**
 * Read an uploaded file and shrink it to a decal-friendly data URL. The object
 * URL is always revoked, including when the browser cannot decode the file.
 */
export async function readImageFile(
  file: File,
  maxEdge: number = ARTWORK_MAX_EDGE,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return drawToDataUrl(
      image,
      image.naturalWidth,
      image.naturalHeight,
      maxEdge,
      "image/png",
      0.9,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Capture the current 3D frame as a small WebP thumbnail. Returns null when
 * the canvas is missing or tainted, so the cart can fall back to a CSS preview.
 */
export function captureThumbnail(canvas: HTMLCanvasElement | null): string | null {
  if (!canvas || canvas.width === 0 || canvas.height === 0) {
    return null;
  }
  try {
    return drawToDataUrl(
      canvas,
      canvas.width,
      canvas.height,
      THUMBNAIL_MAX_EDGE,
      "image/webp",
      0.8,
    );
  } catch {
    return null;
  }
}
