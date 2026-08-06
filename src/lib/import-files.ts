import JSZip from "jszip";
import {
  importFromPackage,
  importHtmlPlusMedia,
  importHtmlString,
  type ImportResult,
} from "./html-import";
import { isMediaName, isZipName, type VirtualFile } from "./media";

export function filesToVirtual(files: File[]): VirtualFile[] {
  return files.map((f) => ({
    name: f.name,
    path: ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(
      /\\/g,
      "/",
    ),
    data: f,
  }));
}

export type PendingHtmlImport = {
  text: string;
  fileName: string;
  htmlPath: string;
  slideCount: number;
  localMediaRefs: number;
};

/** After an HTML-only zip, attach the uploads folder / more files. */
export async function finishWithMedia(
  pending: PendingHtmlImport,
  media: FileList | File[],
): Promise<ImportResult> {
  const list = Array.from(media);
  if (!list.length) return { ok: false, error: "No media files selected" };

  const zip = list.find((f) => isZipName(f.name, f.type));
  let virtual: VirtualFile[] = [];
  if (zip && list.length === 1) {
    try {
      virtual = await expandZip(zip);
    } catch {
      return { ok: false, error: "Could not open that media zip" };
    }
  } else {
    virtual = filesToVirtual(list);
  }

  // Keep only real media (+ ignore stray html)
  virtual = virtual.filter((f) => isMediaName(f.name) || isMediaName(f.path));
  if (!virtual.length) {
    return {
      ok: false,
      error: "That folder had no pictures. Pick the uploads folder that holds your deck images.",
    };
  }

  return importHtmlPlusMedia(
    { text: pending.text, fileName: pending.fileName, htmlPath: pending.htmlPath },
    virtual,
  );
}

async function expandZip(file: File): Promise<VirtualFile[]> {
  const zip = await JSZip.loadAsync(file);
  const out: VirtualFile[] = [];
  for (const path of Object.keys(zip.files)) {
    const entry = zip.files[path];
    if (!entry || entry.dir) continue;
    const normalized = path.replace(/\\/g, "/");
    if (normalized.startsWith("__MACOSX/") || normalized.endsWith(".DS_Store")) continue;
    const name = normalized.split("/").pop() || normalized;
    const blob = await entry.async("blob");
    out.push({ name, path: normalized, data: blob });
  }
  return out;
}

/**
 * One entry: HTML file, folder of HTML+assets, or a .zip of the whole deck.
 * No multi-select jargon — package the deck, drop it, done.
 */
export async function importDeckFiles(files: FileList | File[]): Promise<ImportResult> {
  const list = Array.from(files);
  if (!list.length) return { ok: false, error: "Nothing to import" };

  const zip = list.find((f) => isZipName(f.name, f.type));
  if (zip && list.length === 1) {
    try {
      const virtual = await expandZip(zip);
      if (!virtual.length) return { ok: false, error: "That zip is empty" };
      return importFromPackage(virtual);
    } catch {
      return { ok: false, error: "Could not open that zip" };
    }
  }

  if (zip) {
    try {
      const fromZip = await expandZip(zip);
      const rest = list.filter((f) => f !== zip);
      return importFromPackage([...fromZip, ...filesToVirtual(rest)]);
    } catch {
      return { ok: false, error: "Could not open that zip" };
    }
  }

  if (list.length > 1 || list.some((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath)) {
    return importFromPackage(filesToVirtual(list));
  }

  const only = list[0]!;
  const name = only.name.toLowerCase();
  if (name.endsWith(".html") || name.endsWith(".htm") || only.type.includes("html")) {
    const text = await only.text();
    // Import slides even without photos; UI offers a second step to attach uploads/.
    return importHtmlString(text, { fileName: only.name, htmlPath: only.name });
  }

  return { ok: false, error: "Drop an HTML file, a folder, or a zip of the whole deck" };
}

/** Peek pending HTML from a failed/partial package result for the attach-media step. */
export async function extractPendingHtml(files: FileList | File[]): Promise<PendingHtmlImport | null> {
  const list = Array.from(files);
  if (!list.length) return null;

  const zip = list.find((f) => isZipName(f.name, f.type));
  let virtual: VirtualFile[] = [];
  if (zip && list.length === 1) {
    try {
      virtual = await expandZip(zip);
    } catch {
      return null;
    }
  } else if (list.length === 1 && /\.html?$/i.test(list[0]!.name)) {
    const f = list[0]!;
    const text = await f.text();
    const localMediaRefs = (text.match(/uploads\//g) || []).length;
    return {
      text,
      fileName: f.name,
      htmlPath: f.name,
      slideCount: 0,
      localMediaRefs,
    };
  } else {
    virtual = filesToVirtual(list);
  }

  const htmls = virtual.filter((f) => /\.html?$/i.test(f.name));
  if (!htmls.length) return null;
  // Prefer non-SPA, non-backup, shallowest
  htmls.sort((a, b) => a.path.split("/").length - b.path.split("/").length);
  const htmlFile = htmls.find((h) => !/backup/i.test(h.name)) || htmls[0]!;
  const text = await htmlFile.data.text();
  return {
    text,
    fileName: htmlFile.name,
    htmlPath: htmlFile.path,
    slideCount: 0,
    localMediaRefs: (text.match(/uploads\//g) || []).length,
  };
}
