/**
 * Durable media for stage uploads.
 * Blob URLs die on reload — store binary in IndexedDB and keep a stable `idb:…` ref in deck JSON.
 */

const DB_NAME = "christman-stage-media";
const DB_VERSION = 1;
const STORE = "files";

export type MediaRecord = {
  blob: Blob;
  fileName: string;
  type: string;
  createdAt: number;
};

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
    req.onerror = () => reject(req.error ?? new Error("media idb open failed"));
  });
}

function mediaId(): string {
  return `m_${Math.random().toString(36).slice(2, 12)}`;
}

export function isIdbMedia(src: string): boolean {
  return typeof src === "string" && src.startsWith("idb:");
}

export function idbKeyFromSrc(src: string): string | null {
  if (!isIdbMedia(src)) return null;
  return src.slice(4);
}

/** Persist a File/Blob; returns stable `idb:…` ref safe to store in deck JSON. */
export async function saveMedia(file: Blob, fileName = "media"): Promise<string> {
  const id = mediaId();
  const record: MediaRecord = {
    blob: file,
    fileName: fileName || "media",
    type: file.type || "application/octet-stream",
    createdAt: Date.now(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return `idb:${id}`;
}

export async function getMediaRecord(src: string): Promise<MediaRecord | null> {
  const key = idbKeyFromSrc(src);
  if (!key) return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => {
      const v = req.result as MediaRecord | undefined;
      resolve(v?.blob ? v : null);
    };
    req.onerror = () => reject(req.error);
  });
}

/** In-memory blob URL cache so the same idb: ref reuses one object URL. */
const urlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

/**
 * Resolve any stage src to a browser-playable URL.
 * - `/media/…`, `https:…`, `data:…` → returned as-is
 * - `idb:…` → blob: object URL (cached)
 * - dead `blob:…` refs from older sessions → empty string (caller shows empty)
 */
export async function resolveMediaUrl(src: string): Promise<string> {
  if (!src) return "";
  if (isIdbMedia(src)) {
    const cached = urlCache.get(src);
    if (cached) return cached;
    const pending = inflight.get(src);
    if (pending) return pending;
    const p = (async () => {
      const rec = await getMediaRecord(src);
      if (!rec) return "";
      const url = URL.createObjectURL(rec.blob);
      urlCache.set(src, url);
      inflight.delete(src);
      return url;
    })().catch(() => {
      inflight.delete(src);
      return "";
    });
    inflight.set(src, p);
    return p;
  }
  // Ephemeral blob URLs from before durable storage — unusable after reload.
  if (src.startsWith("blob:")) return src;
  return src;
}

/** Drop cache entry (does not delete IDB row). */
export function forgetResolvedUrl(src: string) {
  const u = urlCache.get(src);
  if (u) {
    try {
      URL.revokeObjectURL(u);
    } catch {
      /* ignore */
    }
    urlCache.delete(src);
  }
}
