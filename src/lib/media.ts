/** Asset helpers — relative paths must become data: URLs or they die in srcdoc. */

export function mimeFromName(name: string): string {
  const n = name.toLowerCase().split("?")[0] || "";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".gif")) return "image/gif";
  if (n.endsWith(".webp")) return "image/webp";
  if (n.endsWith(".svg")) return "image/svg+xml";
  if (n.endsWith(".avif")) return "image/avif";
  if (n.endsWith(".bmp")) return "image/bmp";
  if (n.endsWith(".mp4")) return "video/mp4";
  if (n.endsWith(".webm")) return "video/webm";
  return "";
}

/** Ensure zip blobs have a usable MIME (zips often ship empty type). */
export function typedBlob(file: Blob, nameHint = ""): Blob {
  if (file.type && file.type !== "application/octet-stream") return file;
  const mime = mimeFromName(nameHint);
  return mime ? new Blob([file], { type: mime }) : file;
}

/** Zip entries often have empty Blob.type — force a real image MIME so data: URLs render. */
export function fileToDataUrl(file: Blob, nameHint = ""): Promise<string> {
  const typed = typedBlob(file, nameHint);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(typed);
  });
}

/**
 * Fast path for import: blob: object URLs (no giant base64).
 * Big decks actually load; data: URLs were hanging/failing the import.
 */
export function fileToObjectUrl(file: Blob, nameHint = ""): string {
  return URL.createObjectURL(typedBlob(file, nameHint));
}

export function isImageName(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?|$)/i.test(name);
}

export function isMediaName(name: string): boolean {
  return isImageName(name) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(name);
}

/** Normalize paths for matching (spaces, %20, Mac junk). */
export function normalizeAssetPath(p: string): string {
  let s = p.replace(/\\/g, "/").trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    /* keep raw */
  }
  return s.replace(/^\.?\//, "");
}

export function isCssName(name: string): boolean {
  return /\.css$/i.test(name);
}

export function isZipName(name: string, type = ""): boolean {
  const n = name.toLowerCase();
  return n.endsWith(".zip") || type.includes("zip");
}

function pathKeys(path: string): string[] {
  const normalized = normalizeAssetPath(path);
  const parts = normalized.split("/").filter(Boolean);
  const base = parts[parts.length - 1] || normalized;
  const keys = new Set<string>();
  const add = (k: string) => {
    if (!k) return;
    keys.add(k);
    keys.add(k.toLowerCase());
    keys.add(`./${k}`);
    // spaces ↔ %20 so HTML refs and zip paths still meet
    if (k.includes(" ")) {
      keys.add(k.replace(/ /g, "%20"));
      keys.add(k.replace(/ /g, "%20").toLowerCase());
    }
    if (k.includes("%20")) {
      try {
        const d = decodeURIComponent(k);
        keys.add(d);
        keys.add(d.toLowerCase());
      } catch {
        /* ignore */
      }
    }
  };
  add(normalized);
  add(base);
  for (let i = 0; i < parts.length; i++) add(parts.slice(i).join("/"));
  for (const p of ["images", "img", "assets", "media", "static", "pics", "uploads"]) {
    add(`${p}/${base}`);
  }
  return [...keys];
}

export type VirtualFile = {
  name: string;
  path: string;
  data: Blob;
};

/**
 * Map path variants → durable media URLs for images + video.
 * Images use data: URLs so they survive IndexedDB reload (blob: dies on refresh).
 * Large video stays blob: for speed (session-only until re-import).
 */
export async function buildAssetMap(files: VirtualFile[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const f of files) {
    if (!isMediaName(f.name) && !isMediaName(f.path)) continue;
    try {
      const name = f.name || f.path;
      const isVideo = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(name);
      const url = isVideo
        ? fileToObjectUrl(f.data, name)
        : await fileToDataUrl(f.data, name);
      if (!url) continue;
      for (const key of pathKeys(f.path || f.name)) map.set(key, url);
      const base = normalizeAssetPath(f.path || f.name).split("/").pop() || f.name;
      map.set(base, url);
      map.set(base.toLowerCase(), url);
    } catch {
      /* skip */
    }
  }
  return map;
}

export async function buildCssMap(files: VirtualFile[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const f of files) {
    if (!isCssName(f.name) && !isCssName(f.path)) continue;
    try {
      const text = await f.data.text();
      for (const key of pathKeys(f.path || f.name)) map.set(key, text);
    } catch {
      /* skip */
    }
  }
  return map;
}

export function htmlDirOf(path: string): string {
  const n = path.replace(/\\/g, "/");
  if (!n.includes("/")) return "";
  return n.replace(/\/[^/]+$/, "");
}

export function joinPath(dir: string, rel: string): string {
  if (/^(data:|blob:|https?:|\/\/)/i.test(rel)) return rel;
  let folder = dir.replace(/\\/g, "/");
  if (folder.includes(".") && !folder.endsWith("/")) folder = folder.replace(/\/[^/]+$/, "");
  folder = folder.replace(/\/$/, "");
  const stack = folder ? folder.split("/").filter(Boolean) : [];
  for (const part of rel.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

/**
 * Resolve a media URL against the asset map.
 * Relative paths that don't resolve stay relative (caller tracks missing).
 */
export function resolveMediaUrl(
  raw: string | null | undefined,
  assets: Map<string, string>,
  baseDir = "",
): string {
  if (!raw) return "";
  let url = raw.trim().replace(/^['"]|['"]$/g, "");
  if (!url || url === "none") return "";

  const css = url.match(/^url\(\s*['"]?(.+?)['"]?\s*\)$/i);
  if (css?.[1]) url = css[1].trim();

  if (/^(data:|blob:|https?:)/i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;

  url = normalizeAssetPath(url);
  const fromBase = baseDir ? normalizeAssetPath(joinPath(baseDir, url)) : url;
  const cleaned = fromBase.replace(/^\.\//, "");
  const base = cleaned.split("/").pop() || cleaned;

  const candidates = [
    url,
    fromBase,
    cleaned,
    cleaned.toLowerCase(),
    base,
    base.toLowerCase(),
    `./${cleaned}`,
    `./${base}`,
    ...pathKeys(cleaned),
    ...pathKeys(url),
  ];

  for (const c of candidates) {
    const hit = assets.get(c) || assets.get(c.toLowerCase()) || assets.get(normalizeAssetPath(c));
    if (hit) return hit;
  }

  // basename match only when unique among asset basenames (avoid wrong photo)
  const baseLower = base.toLowerCase();
  const basenameHits: string[] = [];
  for (const [key, val] of assets) {
    const kBase = key.split("/").pop()?.toLowerCase() || "";
    if (kBase === baseLower || key.toLowerCase() === baseLower) {
      if (!basenameHits.includes(val)) basenameHits.push(val);
    }
  }
  if (basenameHits.length === 1) return basenameHits[0]!;

  return url;
}

export function rewriteCssUrls(css: string, assets: Map<string, string>, baseDir = ""): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (_m, _q, raw: string) => {
    const resolved = resolveMediaUrl(raw, assets, baseDir);
    return `url("${resolved.replace(/"/g, '\\"')}")`;
  });
}
