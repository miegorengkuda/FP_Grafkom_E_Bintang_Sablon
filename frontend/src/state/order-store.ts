import type { OrderArtifact, OrderBundle } from "./order-bundle";

export const ORDER_STORE_DB_NAME = "bintang-order-bundles";
export const ORDER_STORE_DB_VERSION = 1;
export const ORDER_BUNDLE_STORE_NAME = "bundles";
export const ORDER_ARTIFACT_STORE_NAME = "artifacts";

interface StoredBundle {
  readonly designId: string;
  readonly bundle: OrderBundle;
}

interface StoredArtifact {
  readonly path: string;
  readonly blob: Blob;
  readonly mimeType: string;
  readonly createdAt: number;
}

const memoryBundles = new Map<string, StoredBundle>();
const memoryArtifacts = new Map<string, StoredArtifact>();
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
      const request = factory.open(
        ORDER_STORE_DB_NAME,
        ORDER_STORE_DB_VERSION,
      );
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(ORDER_BUNDLE_STORE_NAME)) {
          database.createObjectStore(ORDER_BUNDLE_STORE_NAME, {
            keyPath: "designId",
          });
        }
        if (!database.objectStoreNames.contains(ORDER_ARTIFACT_STORE_NAME)) {
          database.createObjectStore(ORDER_ARTIFACT_STORE_NAME, {
            keyPath: "path",
          });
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

async function putBundle(record: StoredBundle): Promise<void> {
  const database = await openDatabase();
  if (!database) {
    memoryBundles.set(record.designId, record);
    return;
  }
  try {
    const transaction = database.transaction(
      ORDER_BUNDLE_STORE_NAME,
      "readwrite",
    );
    transaction.objectStore(ORDER_BUNDLE_STORE_NAME).put(record);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    memoryBundles.set(record.designId, record);
  }
}

async function putArtifact(record: StoredArtifact): Promise<void> {
  const database = await openDatabase();
  if (!database) {
    memoryArtifacts.set(record.path, record);
    return;
  }
  try {
    const transaction = database.transaction(
      ORDER_ARTIFACT_STORE_NAME,
      "readwrite",
    );
    transaction.objectStore(ORDER_ARTIFACT_STORE_NAME).put(record);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    memoryArtifacts.set(record.path, record);
  }
}

async function getBundle(
  designId: string,
): Promise<StoredBundle | null> {
  const database = await openDatabase();
  if (!database) {
    return memoryBundles.get(designId) ?? null;
  }
  try {
    const transaction = database.transaction(
      ORDER_BUNDLE_STORE_NAME,
      "readonly",
    );
    const request = transaction
      .objectStore(ORDER_BUNDLE_STORE_NAME)
      .get(designId) as IDBRequest<StoredBundle | undefined>;
    const record = await new Promise<StoredBundle | undefined>(
      (resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    return record ?? memoryBundles.get(designId) ?? null;
  } catch {
    return memoryBundles.get(designId) ?? null;
  }
}

async function allBundles(): Promise<StoredBundle[]> {
  const database = await openDatabase();
  if (!database) {
    return [...memoryBundles.values()];
  }
  try {
    const transaction = database.transaction(
      ORDER_BUNDLE_STORE_NAME,
      "readonly",
    );
    const request = transaction
      .objectStore(ORDER_BUNDLE_STORE_NAME)
      .getAll() as IDBRequest<StoredBundle[]>;
    const records = await new Promise<StoredBundle[]>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const merged = new Map<string, StoredBundle>();
    for (const record of records) {
      merged.set(record.designId, record);
    }
    for (const record of memoryBundles.values()) {
      merged.set(record.designId, record);
    }
    return [...merged.values()];
  } catch {
    return [...memoryBundles.values()];
  }
}

async function getArtifact(path: string): Promise<StoredArtifact | null> {
  const database = await openDatabase();
  if (!database) {
    return memoryArtifacts.get(path) ?? null;
  }
  try {
    const transaction = database.transaction(
      ORDER_ARTIFACT_STORE_NAME,
      "readonly",
    );
    const request = transaction
      .objectStore(ORDER_ARTIFACT_STORE_NAME)
      .get(path) as IDBRequest<StoredArtifact | undefined>;
    const record = await new Promise<StoredArtifact | undefined>(
      (resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    return record ?? memoryArtifacts.get(path) ?? null;
  } catch {
    return memoryArtifacts.get(path) ?? null;
  }
}

/** Persist a bundle and all of its production artifacts. */
export async function saveOrderBundle(
  bundle: OrderBundle,
  artifacts: readonly OrderArtifact[],
): Promise<void> {
  await putBundle({ designId: bundle.designId, bundle });
  const createdAt = Date.now();
  for (const artifact of artifacts) {
    await putArtifact({
      path: artifact.path,
      blob: artifact.blob,
      mimeType: artifact.mimeType,
      createdAt,
    });
  }
}

/** Read one bundle by design id. */
export async function loadOrderBundle(
  designId: string,
): Promise<OrderBundle | null> {
  return (await getBundle(designId))?.bundle ?? null;
}

/** Read every stored bundle, newest first. */
export async function listOrderBundles(): Promise<readonly OrderBundle[]> {
  const records = await allBundles();
  return records
    .map((record) => record.bundle)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

/** Read one artifact by its logical path. */
export async function loadOrderArtifact(
  path: string,
): Promise<Blob | null> {
  return (await getArtifact(path))?.blob ?? null;
}

/** Read every artifact belonging to one design. */
export async function loadOrderArtifacts(
  designId: string,
): Promise<ReadonlyMap<string, Blob>> {
  const prefix = `orders/${designId}/`;
  const database = await openDatabase();
  const records: StoredArtifact[] = [];
  if (database) {
    try {
      const transaction = database.transaction(
        ORDER_ARTIFACT_STORE_NAME,
        "readonly",
      );
      const request = transaction
        .objectStore(ORDER_ARTIFACT_STORE_NAME)
        .getAll() as IDBRequest<StoredArtifact[]>;
      const stored = await new Promise<StoredArtifact[]>(
        (resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        },
      );
      records.push(...stored);
    } catch {
      // The memory fallback below remains available.
    }
  }
  records.push(...memoryArtifacts.values());
  const result = new Map<string, Blob>();
  for (const record of records) {
    if (record.path.startsWith(prefix)) {
      result.set(record.path, record.blob);
    }
  }
  return result;
}

/** Delete a bundle and its production artifacts. */
export async function deleteOrderBundle(designId: string): Promise<void> {
  const artifacts = await loadOrderArtifacts(designId);
  const database = await openDatabase();
  if (!database) {
    memoryBundles.delete(designId);
    for (const path of artifacts.keys()) {
      memoryArtifacts.delete(path);
    }
    return;
  }
  try {
    const transaction = database.transaction(
      [ORDER_BUNDLE_STORE_NAME, ORDER_ARTIFACT_STORE_NAME],
      "readwrite",
    );
    transaction.objectStore(ORDER_BUNDLE_STORE_NAME).delete(designId);
    const artifactStore = transaction.objectStore(ORDER_ARTIFACT_STORE_NAME);
    for (const path of artifacts.keys()) {
      artifactStore.delete(path);
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    memoryBundles.delete(designId);
    for (const path of artifacts.keys()) {
      memoryArtifacts.delete(path);
    }
  }
}

/** Clear the in-memory fallback for deterministic tests. */
export function clearOrderMemoryStore(): void {
  memoryBundles.clear();
  memoryArtifacts.clear();
}
