/**
 * IndexedDB cache for garment images, keyed by Storage path, so the closet renders
 * from the phone and cloud egress stays near zero. No dependencies; every function
 * degrades silently when IndexedDB is unavailable (private browsing, old WebViews).
 */

const DB_NAME = 'kapaat-images';
const STORE = 'blobs';
const VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | undefined;

/**
 * Opens (once) the database.
 *
 * @returns The database, or `null` when IndexedDB cannot be used.
 * @remarks A failure is remembered, so a browser without IndexedDB is not retried on
 * every call.
 */
function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, VERSION);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/**
 * Runs one request inside a transaction and waits for the transaction to finish.
 *
 * @param mode - Transaction mode.
 * @param run - Creates the request on the object store.
 * @returns The request's result, or `undefined` on any failure.
 * @remarks Resolving on `oncomplete` (not on the request) guarantees a write is
 * durable before the promise settles.
 */
async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => resolve(undefined);
      tx.onabort = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/**
 * Stores an image.
 *
 * @param key - Normally the Storage path, e.g. `<user>/cutouts/<id>.webp`.
 * @param blob - The image bytes.
 * @returns True when the write completed.
 */
export async function putBlob(key: string, blob: Blob): Promise<boolean> {
  const done = await transact('readwrite', (store) => store.put(blob, key));
  return done !== undefined;
}

/**
 * Reads an image.
 *
 * @param key - The cache key.
 * @returns The blob, or `undefined` when it is not cached.
 */
export async function getBlob(key: string): Promise<Blob | undefined> {
  const value = await transact('readonly', (store) => store.get(key));
  return value instanceof Blob ? value : undefined;
}

/**
 * Removes an image.
 *
 * @param key - The cache key.
 * @returns Resolves when the delete has finished (or was not needed).
 */
export async function deleteBlob(key: string): Promise<void> {
  await transact('readwrite', (store) => store.delete(key));
}

/**
 * Lists every cached key.
 *
 * @returns All keys, in key order.
 */
export async function listKeys(): Promise<string[]> {
  const keys = await transact('readonly', (store) => store.getAllKeys());
  return (keys ?? []).map(String);
}

/**
 * Empties the cache, for example on sign-out.
 *
 * @returns Resolves when the store has been cleared.
 */
export async function clearImages(): Promise<void> {
  await transact('readwrite', (store) => store.clear());
}

/**
 * Cache-first read: returns the cached image or fetches and caches it.
 *
 * @param key - The cache key.
 * @param fetchRemote - Downloads the image when it is not cached (for example from
 * Supabase Storage); return `null` on failure.
 * @returns The image, or `null` when neither the cache nor the network has it.
 * @remarks This is what keeps Supabase egress near zero: each image crosses the network
 * once per device, then lives in IndexedDB.
 */
export async function getOrFetch(key: string, fetchRemote: () => Promise<Blob | null>): Promise<Blob | null> {
  const cached = await getBlob(key);
  if (cached) return cached;
  const fresh = await fetchRemote();
  if (fresh) await putBlob(key, fresh);
  return fresh;
}
