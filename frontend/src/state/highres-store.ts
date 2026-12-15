import type { PrintLayer } from "./config";

/** IndexedDB database used for artwork that is too large for localStorage. */
export const HIGH_RES_DB_NAME = "bintang-highres-artwork";
export const HIGH_RES_DB_VERSION = 1;
export const HIGH_RES_STORE_NAME = "artwork";

interface StoredArtwork {
  readonly key: string;
  readonly blob: Blob;
  readonly contentHash: string;
  readonly createdAt: number;
}

export interface HighResArtworkReference {
  readonly id?: string;
  readonly url: string;
  readonly highResKey?: string;
}

export interface StoredHighResArtwork {
  readonly contentHash: string;
  readonly key: string;
}

const memoryStore = new Map<string, StoredArtwork>();
let databasePromise: Promise<IDBDatabase | null> | null = null;

function indexedDatabase(): IDBFactory | null {
  try {
    return globalThis.indexedDB ?? null;
  } catch {
    return null;
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) {
    return databasePromise;
  }
  const factory = indexedDatabase();
  if (!factory) {
    databasePromise = Promise.resolve(null);
    return databasePromise;
  }

  databasePromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = factory.open(HIGH_RES_DB_NAME, HIGH_RES_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(HIGH_RES_STORE_NAME)) {
          database.createObjectStore(HIGH_RES_STORE_NAME, { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

async function putRecord(record: StoredArtwork): Promise<void> {
  const database = await openDatabase();
  if (!database) {
    memoryStore.set(record.key, record);
    return;
  }
  try {
    const transaction = database.transaction(HIGH_RES_STORE_NAME, "readwrite");
    transaction.objectStore(HIGH_RES_STORE_NAME).put(record);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB write failed"));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB write aborted"));
    });
  } catch {
    memoryStore.set(record.key, record);
  }
}

async function getRecord(key: string): Promise<StoredArtwork | null> {
  const database = await openDatabase();
  if (!database) {
    return memoryStore.get(key) ?? null;
  }
  try {
    const transaction = database.transaction(HIGH_RES_STORE_NAME, "readonly");
    const record = await requestResult(
      transaction.objectStore(HIGH_RES_STORE_NAME).get(key) as IDBRequest<
        StoredArtwork | undefined
      >,
    );
    return record ?? null;
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let result = "";
  for (const byte of bytes) {
    result += byte.toString(16).padStart(2, "0");
  }
  return result;
}

function fallbackHash(bytes: Uint8Array): string {
  let value = 2166136261;
  for (const byte of bytes) {
    value ^= byte;
    value = Math.imul(value, 16777619);
  }
  return `fnv1a-${(value >>> 0).toString(16).padStart(8, "0")}`;
}

async function digestBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest("SHA-256", copy.buffer);
    return bytesToHex(new Uint8Array(digest));
  }
  return fallbackHash(copy);
}

async function hashText(text: string): Promise<string> {
  return digestBytes(new TextEncoder().encode(text));
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

function decodeBase64(value: string): Uint8Array {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Convert a data URL to its original bytes without changing the image. */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma === -1) {
    throw new Error("Data URL tidak valid.");
  }
  const metadata = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const isBase64 = metadata.endsWith(";base64");
  const mediaType = metadata.replace(/;base64$/, "") || "application/octet-stream";
  const bytes = isBase64
    ? decodeBase64(payload)
    : new TextEncoder().encode(decodeURIComponent(payload));
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: mediaType });
}

async function sourceToBlob(source: Blob | string): Promise<Blob> {
  if (typeof source !== "string") {
    return source;
  }
  if (source.startsWith("data:")) {
    return dataUrlToBlob(source);
  }
  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`Gagal membaca artwork (${response.status}).`);
  }
  return response.blob();
}

/**
 * Store the original artwork bytes. The source is indexed by its SHA-256
 * content hash and by a stable hash of the supplied key, so a lightweight
 * preview URL can still find the original after a reload.
 */
export async function putHighResArtwork(
  key: string,
  source: Blob | string,
): Promise<StoredHighResArtwork> {
  const blob = await sourceToBlob(source);
  const contentHash = await digestBytes(await blobBytes(blob));
  const createdAt = Date.now();
  const aliases = new Set<string>([
    contentHash,
    `sha256:${contentHash}`,
    `key:${await hashText(key)}`,
  ]);
  if (key.length > 0 && key.length <= 256) {
    aliases.add(key);
  }

  for (const alias of aliases) {
    await putRecord({ key: alias, blob, contentHash, createdAt });
  }
  return { contentHash, key };
}

/** Alias with a verb that reads naturally at call sites. */
export const storeHighResArtwork = putHighResArtwork;

function referenceCandidates(reference: HighResArtworkReference | string): string[] {
  if (typeof reference === "string") {
    return [reference, `key:${reference}`];
  }
  const candidates = [
    reference.highResKey,
    reference.id,
    reference.url,
  ].filter((value): value is string => typeof value === "string" && value.length > 0);
  return candidates;
}

/** Read the original bytes for a layer id, preview URL, or content hash. */
export async function getHighResArtwork(
  reference: HighResArtworkReference | string,
): Promise<Blob | null> {
  const candidates = referenceCandidates(reference);
  for (const candidate of candidates) {
    const direct = await getRecord(candidate);
    if (direct) {
      return direct.blob;
    }
    const keyed = await getRecord(`key:${await hashText(candidate)}`);
    if (keyed) {
      return keyed.blob;
    }
    const contentHash = await getRecord(`sha256:${candidate}`);
    if (contentHash) {
      return contentHash.blob;
    }
  }
  return null;
}

async function decodeBlob(blob: Blob): Promise<HTMLImageElement | ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(blob);
  }
  if (typeof Image === "undefined" || typeof URL?.createObjectURL !== "function") {
    throw new Error("Browser tidak dapat mendekode artwork.");
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function decodeUrl(url: string): Promise<HTMLImageElement> {
  if (typeof Image === "undefined") {
    throw new Error("Browser tidak dapat mendekode artwork.");
  }
  const image = new Image();
  image.decoding = "async";
  image.onload = () => undefined;
  image.src = url;
  await image.decode();
  return image;
}

/** Decode a stored high-resolution source, or return null when unavailable. */
export async function decodeHighResArtwork(
  reference: HighResArtworkReference | string,
): Promise<HTMLImageElement | ImageBitmap | null> {
  const blob = await getHighResArtwork(reference);
  if (!blob) {
    return null;
  }
  try {
    return await decodeBlob(blob);
  } catch {
    return null;
  }
}

/**
 * Resolve a layer to its original high-resolution image. If no high-resolution
 * copy exists, the persisted lightweight preview is returned as a safe
 * fallback.
 */
export async function resolveHighResArtwork(
  layerOrUrl: HighResArtworkReference | string,
): Promise<HTMLImageElement | ImageBitmap> {
  const highResolution = await decodeHighResArtwork(layerOrUrl);
  if (highResolution) {
    return highResolution;
  }
  const url = typeof layerOrUrl === "string" ? layerOrUrl : layerOrUrl.url;
  return decodeUrl(url);
}

/** Remove one high-resolution source and all of its known aliases. */
export async function removeHighResArtwork(
  reference: HighResArtworkReference | string,
): Promise<void> {
  const candidates = referenceCandidates(reference);
  const database = await openDatabase();
  if (!database) {
    for (const candidate of candidates) {
      memoryStore.delete(candidate);
      memoryStore.delete(`key:${await hashText(candidate)}`);
    }
    return;
  }
  try {
    const transaction = database.transaction(HIGH_RES_STORE_NAME, "readwrite");
    const store = transaction.objectStore(HIGH_RES_STORE_NAME);
    for (const candidate of candidates) {
      store.delete(candidate);
      store.delete(`key:${await hashText(candidate)}`);
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    for (const candidate of candidates) {
      memoryStore.delete(candidate);
      memoryStore.delete(`key:${await hashText(candidate)}`);
    }
  }
}

/** Clear the in-memory fallback. Intended for deterministic tests. */
export function clearHighResMemoryStore(): void {
  memoryStore.clear();
}

export type { PrintLayer };
