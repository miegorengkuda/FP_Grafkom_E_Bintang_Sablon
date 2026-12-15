import type { Config } from "./config";
import { zoneLayers } from "./design";
import { dataUrlToBlob } from "./highres-store";

export const MOCKUP_DB_NAME = "bintang-mockup-snapshots";
export const MOCKUP_DB_VERSION = 1;
export const MOCKUP_STORE_NAME = "snapshots";
export const MOCKUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Bump when the capture renderer or presentation format changes. */
export const MOCKUP_CAPTURE_VERSION = 2;

export type MockupAngle = "front" | "back" | "left" | "right";
export type MockupAngleImages = Record<MockupAngle, string>;

interface StoredMockupSnapshots {
  readonly itemId: string;
  readonly fingerprint: string;
  readonly createdAt: number;
  readonly images: Readonly<Record<MockupAngle, Blob>>;
}

export interface MockupSnapshotSet {
  readonly itemId: string;
  readonly fingerprint: string;
  readonly createdAt: number;
  readonly images: Readonly<Record<MockupAngle, Blob>>;
}

const memoryStore = new Map<string, StoredMockupSnapshots>();
let databasePromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) {
    return databasePromise;
  }
  let factory: IDBFactory | null = null;
  try {
    factory = globalThis.indexedDB ?? null;
  } catch {
    factory = null;
  }
  if (!factory) {
    databasePromise = Promise.resolve(null);
    return databasePromise;
  }
  databasePromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = factory.open(MOCKUP_DB_NAME, MOCKUP_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(MOCKUP_STORE_NAME)) {
          database.createObjectStore(MOCKUP_STORE_NAME, { keyPath: "itemId" });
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

async function putRecord(record: StoredMockupSnapshots): Promise<void> {
  const database = await openDatabase();
  if (!database) {
    memoryStore.set(record.itemId, record);
    return;
  }
  try {
    const transaction = database.transaction(MOCKUP_STORE_NAME, "readwrite");
    transaction.objectStore(MOCKUP_STORE_NAME).put(record);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    memoryStore.set(record.itemId, record);
  }
}

async function getRecord(itemId: string): Promise<StoredMockupSnapshots | null> {
  const database = await openDatabase();
  if (!database) {
    return memoryStore.get(itemId) ?? null;
  }
  try {
    const transaction = database.transaction(MOCKUP_STORE_NAME, "readonly");
    const request = transaction.objectStore(MOCKUP_STORE_NAME).get(itemId);
    const record = await new Promise<StoredMockupSnapshots | undefined>(
      (resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    return record ?? memoryStore.get(itemId) ?? null;
  } catch {
    return memoryStore.get(itemId) ?? null;
  }
}

function stableHash(text: string): string {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16).padStart(8, "0");
}

/** Stable fingerprint of everything that can change a garment mockup. */
export function mockupConfigFingerprint(config: Config): string {
  const designs = Object.entries(config.designs)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([zone, design]) => ({
      zone,
      layers: zoneLayers(design).map((layer) => ({
        id: layer.id,
        url: layer.url,
        inkId: layer.inkId ?? null,
        x: layer.x,
        y: layer.y,
        scale: layer.scale,
        rotation: layer.rotation,
      })),
    }));
  return stableHash(
    JSON.stringify({
      captureVersion: MOCKUP_CAPTURE_VERSION,
      productId: config.productId,
      sizeId: config.sizeId,
      colorId: config.colorId,
      fabricId: config.fabricId,
      designs,
    }),
  );
}

/** Cache all four mockup angles for one cart item. */
export async function saveMockupSnapshots(
  itemId: string,
  images: MockupAngleImages,
  fingerprint: string,
): Promise<void> {
  const blobs: Record<MockupAngle, Blob> = {
    front: await dataUrlToBlob(images.front),
    back: await dataUrlToBlob(images.back),
    left: await dataUrlToBlob(images.left),
    right: await dataUrlToBlob(images.right),
  };
  await putRecord({
    itemId,
    fingerprint,
    createdAt: Date.now(),
    images: blobs,
  });
}

/** Read the cached mockup angles for one cart item. */
export async function loadMockupSnapshots(
  itemId: string,
): Promise<MockupSnapshotSet | null> {
  return getRecord(itemId);
}

/** True when all four angles match the current config and are still fresh. */
export async function hasFreshMockupSnapshots(
  itemId: string,
  fingerprint: string,
  now = Date.now(),
): Promise<boolean> {
  const snapshots = await getRecord(itemId);
  if (!snapshots || snapshots.fingerprint !== fingerprint) {
    return false;
  }
  if (now - snapshots.createdAt > MOCKUP_MAX_AGE_MS) {
    return false;
  }
  return (["front", "back", "left", "right"] as const).every(
    (angle) => snapshots.images[angle] instanceof Blob,
  );
}

/** Remove one cart item's cached mockups. */
export async function removeMockupSnapshots(itemId: string): Promise<void> {
  const database = await openDatabase();
  if (!database) {
    memoryStore.delete(itemId);
    return;
  }
  try {
    const transaction = database.transaction(MOCKUP_STORE_NAME, "readwrite");
    transaction.objectStore(MOCKUP_STORE_NAME).delete(itemId);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    memoryStore.delete(itemId);
  }
}

/** Clear the in-memory fallback for deterministic tests. */
export function clearMockupMemoryStore(): void {
  memoryStore.clear();
}
