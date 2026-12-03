// A tiny key-value store in IndexedDB (database xo, store kv), shared with the current app and the service worker.
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('xo', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction('kv', mode).objectStore('kv'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
/** Reads one value from the kv store. */
export const kvGet = (k: string): Promise<unknown> => tx('readonly', (s) => s.get(k));
/** Writes one value to the kv store. */
export const kvSet = (k: string, v: unknown): Promise<unknown> => tx('readwrite', (s) => s.put(v, k));
/** Empties the kv store. */
export const kvClear = (): Promise<unknown> => tx('readwrite', (s) => s.clear());
