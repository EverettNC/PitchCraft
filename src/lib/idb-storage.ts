/**
 * IndexedDB storage for zustand/persist.
 * Real decks with inlined images blow past localStorage (~5MB).
 * Cardinal Rule 1: it has to actually work.
 */

const DB_NAME = "pitchcraft";
const DB_VERSION = 1;
const STORE = "kv";
const LEGACY_LOCAL_KEY = "pitchcraft-decks-v2";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
  });
}

function idbGet(key: string): Promise<string | null> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => {
          const v = req.result;
          resolve(typeof v === "string" ? v : v == null ? null : String(v));
        };
        req.onerror = () => reject(req.error);
      }),
  );
}

function idbSet(key: string, value: string): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

function idbDel(key: string): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

/** Async storage shape expected by zustand createJSONStorage. */
export const idbStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const hit = await idbGet(name);
      if (hit != null) return hit;
    } catch {
      /* fall through to legacy */
    }

    // One-time migrate of small decks saved under the old localStorage key.
    try {
      const legacy = localStorage.getItem(LEGACY_LOCAL_KEY);
      if (legacy) {
        await idbSet(name, legacy);
        localStorage.removeItem(LEGACY_LOCAL_KEY);
        return legacy;
      }
    } catch {
      /* ignore */
    }
    return null;
  },

  setItem: async (name: string, value: string): Promise<void> => {
    await idbSet(name, value);
    // Clear any leftover localStorage entry so quota errors can't come back.
    try {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },

  removeItem: async (name: string): Promise<void> => {
    await idbDel(name);
    try {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};
