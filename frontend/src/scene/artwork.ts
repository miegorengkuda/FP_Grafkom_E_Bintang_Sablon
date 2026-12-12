const ARTWORK_READY = new Map<string, HTMLImageElement>();
const ARTWORK_PENDING = new Map<string, Promise<HTMLImageElement>>();

/** Artwork already decoded, for synchronous canvas redraws. */
export function peekArtwork(url: string): HTMLImageElement | null {
  return ARTWORK_READY.get(url) ?? null;
}

/**
 * Load print artwork once per URL. Both the 3D compositor and the 2D editor
 * share this cache, so moving a logo never decodes the same image twice.
 */
export function loadArtwork(url: string): Promise<HTMLImageElement> {
  const ready = ARTWORK_READY.get(url);
  if (ready) {
    return Promise.resolve(ready);
  }

  const pending = ARTWORK_PENDING.get(url);
  if (pending) {
    return pending;
  }

  if (typeof Image === "undefined") {
    return Promise.reject(new Error("Artwork images are unavailable outside the browser"));
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.crossOrigin = "anonymous";
    image.onload = () => {
      ARTWORK_READY.set(url, image);
      ARTWORK_PENDING.delete(url);
      resolve(image);
    };
    image.onerror = () => {
      ARTWORK_PENDING.delete(url);
      reject(new Error("Unable to decode artwork"));
    };
    image.src = url;
  });

  ARTWORK_PENDING.set(url, promise);
  return promise;
}
