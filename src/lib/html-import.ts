/**
 * HTML → Deck import.
 *
 * Fidelity contract:
 * - Each slide keeps its original markup.
 * - Document CSS is kept and attached.
 * - Relative images MUST be rewritten to data: URLs via the asset map,
 *   or they will not render in an iframe srcdoc (browser resolves relative
 *   URLs against the parent origin, not the original folder).
 * - We never claim "kept as authored" in the UI unless imagesMissing === 0
 *   and we stored real htmlMarkup for every slide.
 */

import { createDeck, emptySlide, newId, type Deck, type Slide } from "./types";
import {
  htmlDirOf,
  isMediaName,
  resolveMediaUrl,
  rewriteCssUrls,
  type VirtualFile,
} from "./media";

export type ImportResult =
  | {
      ok: true;
      deck: Deck;
      imagesFound: number;
      imagesMissing: number;
      /** True only when every slide has markup and no unresolved local assets */
      preserved: boolean;
      source: string;
    }
  | { ok: false; error: string };

function textOf(el: Element | null | undefined): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function extractDocumentCss(doc: Document, assets: Map<string, string>, baseDir: string): string {
  const chunks: string[] = [];
  for (const style of Array.from(doc.querySelectorAll("style"))) {
    const t = style.textContent || "";
    if (t.trim()) chunks.push(rewriteCssUrls(t, assets, baseDir));
  }
  const htmlStyle = doc.documentElement.getAttribute("style");
  const bodyStyle = doc.body?.getAttribute("style");
  if (htmlStyle) chunks.push(`html { ${rewriteCssUrls(htmlStyle, assets, baseDir)} }`);
  if (bodyStyle) chunks.push(`body { ${rewriteCssUrls(bodyStyle, assets, baseDir)} }`);
  return chunks.join("\n\n");
}

function applyBackgroundAttrs(el: Element, assets: Map<string, string>, baseDir: string) {
  for (const attr of ["data-background-image", "data-background", "data-bg", "data-background-src"]) {
    const v = el.getAttribute(attr);
    if (!v) continue;
    if (/^#|^rgb|^hsl|gradient/i.test(v) && !/url\(/i.test(v) && !/\.(png|jpe?g|gif|webp|svg)/i.test(v)) {
      const style = el.getAttribute("style") || "";
      if (!/background/i.test(style)) el.setAttribute("style", `${style};background:${v}`);
      continue;
    }
    const resolved = resolveMediaUrl(v, assets, baseDir);
    if (resolved) {
      const style = el.getAttribute("style") || "";
      el.setAttribute(
        "style",
        `${style};background-image:url("${resolved.replace(/"/g, '\\"')}");background-size:cover;background-position:center`,
      );
      break;
    }
  }
  const bgColor = el.getAttribute("data-background-color");
  if (bgColor) {
    const style = el.getAttribute("style") || "";
    if (!/background-color/i.test(style)) el.setAttribute("style", `${style};background-color:${bgColor}`);
  }
}

function rewriteMediaInElement(root: Element, assets: Map<string, string>, baseDir: string) {
  applyBackgroundAttrs(root, assets, baseDir);
  const all = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of all) {
    applyBackgroundAttrs(el, assets, baseDir);

    for (const attr of ["src", "data-src", "data-lazy-src", "poster"]) {
      if (!el.hasAttribute(attr)) continue;
      const raw = el.getAttribute(attr);
      if (!raw) continue;
      const resolved = resolveMediaUrl(raw, assets, baseDir);
      if (resolved) {
        el.setAttribute(attr === "data-src" || attr === "data-lazy-src" ? "src" : attr, resolved);
        if (attr === "data-src" || attr === "data-lazy-src") el.removeAttribute(attr);
      }
    }

    if (el.hasAttribute("srcset")) {
      const next = (el.getAttribute("srcset") || "")
        .split(",")
        .map((part) => {
          const bits = part.trim().split(/\s+/);
          if (!bits[0]) return part;
          bits[0] = resolveMediaUrl(bits[0], assets, baseDir) || bits[0];
          return bits.join(" ");
        })
        .join(", ");
      el.setAttribute("srcset", next);
    }

    if (el.hasAttribute("style")) {
      el.setAttribute("style", rewriteCssUrls(el.getAttribute("style") || "", assets, baseDir));
    }
  }
}

function isContentful(el: Element): boolean {
  return el.childElementCount > 0 || textOf(el).length > 0;
}

/** Prefer outermost nodes so nested layout sections don't get treated as slides. */
function topLevel(found: Element[]): Element[] {
  return found.filter((el) => !found.some((o) => o !== el && o.contains(el)));
}

/**
 * Locate slide roots.
 *
 * Real Christman / DesignCanvas decks put <section data-label="…"> inside custom
 * hosts (x-dc, x-import, deck-stage). Direct body>section selectors miss them and
 * the old path fell through to an h1/h2 split that produced the wrong slides.
 */
function findSlideElements(doc: Document): Element[] {
  const reveal = Array.from(doc.querySelectorAll(".reveal .slides > section, .slides > section"));
  if (reveal.length) {
    const flat: Element[] = [];
    for (const sec of reveal) {
      const nested = Array.from(sec.children).filter((c) => c.tagName === "SECTION");
      if (nested.length) flat.push(...nested);
      else flat.push(sec);
    }
    return flat;
  }

  // DesignCanvas / deck-stage: labeled sections are the slides.
  const labeled = Array.from(
    doc.querySelectorAll("section[data-label], section[data-slide], [data-slide]"),
  ).filter(isContentful);
  if (labeled.length >= 2) return topLevel(labeled);

  const selectors = [
    "main > section.slide",
    "main > section",
    "body > section.slide",
    "body > section",
    "section.slide",
    "article.slide",
    "section[data-layout]",
    ".slide",
    // Nested under custom elements / wrappers (x-import, deck-stage, etc.)
    "section",
  ];

  for (const sel of selectors) {
    const found = Array.from(doc.querySelectorAll(sel)).filter(isContentful);
    const top = topLevel(found);
    if (top.length >= 2) return top;
  }

  return [];
}

/** True when the HTML is a JS unpacker shell, not authored slides. */
function looksLikeJsBundledShell(doc: Document): boolean {
  if (
    doc.getElementById("__bundler_loading") ||
    doc.getElementById("__bundler_thumbnail") ||
    doc.querySelector("[id^='__bundler']")
  ) {
    return true;
  }
  const body = doc.body;
  if (!body) return false;
  const text = textOf(body).toLowerCase();
  const hasUnpackCue = text.includes("unpacking") || text.includes("this page requires javascript");
  if (!hasUnpackCue) return false;
  // Only treat as shell when there are no real slide sections in the static DOM.
  return findSlideElements(doc).length < 2;
}

/** Vite/React (and similar) app shells — not pitch decks. */
function isSpaShellHtml(text: string): boolean {
  const hasRoot = /id=["']root["']/i.test(text) || /id=["']app["']/i.test(text);
  const hasModule = /<script[^>]+type=["']module["']/i.test(text);
  const hasSection = /<section\b/i.test(text);
  const hasDataLabel = /data-label=/i.test(text);
  if (hasRoot && hasModule && !hasSection && !hasDataLabel) return true;
  if (hasRoot && !hasSection && text.length < 2500 && /src=["']\/src\//i.test(text)) return true;
  return false;
}

function looksLikeJsBundledShellText(text: string): boolean {
  return /id=["']__bundler_/i.test(text) || (/unpacking/i.test(text) && /__bundler/i.test(text));
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function countImageStats(slides: Slide[]): { imagesFound: number; imagesMissing: number } {
  let imagesFound = 0;
  let imagesMissing = 0;
  const bump = (raw: string) => {
    if (!raw) return;
    const u = decodeHtmlEntities(raw).trim().replace(/^['"]|['"]$/g, "");
    if (!u) return;
    if (/^(data:|blob:|https?:)/i.test(u)) imagesFound += 1;
    else if (
      !u.startsWith("#") &&
      !/^(linear-gradient|radial-gradient|conic-gradient|none|inherit|transparent)/i.test(u)
    ) {
      imagesMissing += 1;
    }
  };
  for (const s of slides) {
    bump(s.backgroundImage);
    bump(s.imageUrl);
    if (s.htmlMarkup) {
      for (const m of s.htmlMarkup.match(/(?:src)=["']([^"']+)["']/gi) || []) {
        const u = m.replace(/^src=["']/i, "").replace(/["']$/, "");
        bump(u);
      }
      for (const m of s.htmlMarkup.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi) || []) {
        const u = m.replace(/^url\(\s*['"]?/i, "").replace(/['"]?\s*\)$/i, "");
        bump(u);
      }
    }
  }
  return { imagesFound, imagesMissing };
}

function fidelitySlideFromElement(
  el: Element,
  index: number,
  css: string,
  assets: Map<string, string>,
  baseDir: string,
): Slide {
  const clone = el.cloneNode(true) as Element;
  rewriteMediaInElement(clone, assets, baseDir);
  clone.querySelectorAll("script").forEach((s) => s.remove());

  // Multi-slide HTML decks (e.g. Nebius) use .slide { opacity:0 } + .slide.on { opacity:1 }.
  // Only the first slide has "on" in the source. In Pitchcraft each slide is alone in an
  // iframe, so every slide must be forced active or slides 2–N look blank.
  clone.classList.add("on", "active", "is-active", "present", "current");
  clone.classList.remove("off", "hidden", "inactive");
  if (clone instanceof HTMLElement) {
    clone.style.opacity = "1";
    clone.style.visibility = "visible";
    clone.style.pointerEvents = "auto";
    // keep absolute fill when original used inset:0
    if (!clone.style.position || clone.style.position === "static") {
      clone.style.position = "absolute";
      clone.style.inset = "0";
    }
  }

  const title =
    textOf(clone.querySelector("h1, h2, h3, .title, [data-title]")) ||
    clone.getAttribute("data-label") ||
    clone.getAttribute("data-slide") ||
    `Slide ${index + 1}`;

  const slide = emptySlide("html");
  slide.id = newId("slide");
  slide.layout = "html";
  slide.title = title.slice(0, 160);
  slide.htmlMarkup = clone.outerHTML;
  slide.htmlCss = css;
  slide.backgroundOverlay = 0;
  slide.bullets = [];

  const firstImg = clone.querySelector("img");
  if (firstImg?.getAttribute("src")) slide.imageUrl = firstImg.getAttribute("src") || "";

  return slide;
}

/**
 * Pitchcraft isolates ONE slide per iframe.
 * Source decks often use .slide { opacity:0 } + .slide.on for multi-slide nav.
 * Also many decks are full-viewport (100vh), not a fixed 1920 design board —
 * forcing a scaled 1920 canvas was cropping / blanking mid-deck slides.
 */
const FIDELITY_STAGE_CSS = `
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    height: 100% !important;
    overflow: hidden !important;
    background: #000 !important;
  }
  /* Fill the Pitchcraft stage (iframe), same as original 100vh deck window */
  #deck, .pc-canvas, .reveal, .slides {
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    margin: 0 !important;
    min-height: 100% !important;
    overflow: hidden !important;
  }
  .pc-canvas {
    transform: none !important;
  }
  /* Always show the single slide living in this iframe */
  .slide, section.slide, .pc-canvas > section, .pc-canvas > .slide,
  #deck > section, #deck > .slide {
    opacity: 1 !important;
    visibility: visible !important;
    pointer-events: auto !important;
    display: block !important;
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    max-width: none !important;
    max-height: none !important;
  }
  /* Don't kill intentional inner transforms (e.g. .bg scale) — only the root slide */
  .slide.pc-solo-slide {
    transform: none !important;
  }
`;

/** Build srcdoc for a fidelity slide — complete document, no theme injection. */
export function buildFidelitySrcDoc(slide: Slide, sharedCss = ""): string {
  // Prefer slide-local CSS; sharedCss is often the same document CSS duplicated.
  const cssParts = [slide.htmlCss, sharedCss].filter(Boolean);
  const css = cssParts.length === 2 && cssParts[0] === cssParts[1] ? cssParts[0]! : cssParts.join("\n");
  let markup = slide.htmlMarkup || "<div></div>";

  // Ensure root has class "on" + marker for solo display
  markup = markup.replace(
    /^(<(?:section|div|article)\b)([^>]*)(>)/i,
    (_m, open: string, mid: string, close: string) => {
      if (/class=["'][^"']*["']/.test(mid)) {
        return (
          open +
          mid.replace(/class=["']([^"']*)["']/, (_c: string, cls: string) => {
            let next = cls;
            if (!/\bon\b/i.test(next)) next = `${next} on`.trim();
            if (!/\bpc-solo-slide\b/i.test(next)) next = `${next} pc-solo-slide`.trim();
            return `class="${next}"`;
          }) +
          close
        );
      }
      return `${open}${mid} class="slide on pc-solo-slide"${close}`;
    },
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${css}
${FIDELITY_STAGE_CSS}
</style>
</head>
<body>
<div class="pc-canvas" id="deck">
${markup}
</div>
</body>
</html>`;
}

export function importHtmlString(
  html: string,
  opts: {
    fileName?: string;
    assets?: Map<string, string>;
    htmlPath?: string;
  } = {},
): ImportResult {
  const { fileName, assets = new Map(), htmlPath = "" } = opts;
  if (!html?.trim()) return { ok: false, error: "Empty HTML" };

  if (isSpaShellHtml(html)) {
    return {
      ok: false,
      error:
        "That HTML is an app shell (Vite/React), not a slide deck. Import the authored .dc.html + images package instead.",
    };
  }

  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, "text/html");
  } catch {
    return { ok: false, error: "Could not parse HTML" };
  }

  if (looksLikeJsBundledShell(doc)) {
    return {
      ok: false,
      error:
        "That file is a JavaScript-bundled shell (it unpacks at runtime). Pitchcraft needs the authored HTML — use the .dc.html / folder package with images, not the standalone bundler export.",
    };
  }

  const baseDir = htmlPath ? htmlDirOf(htmlPath) : "";
  const css = extractDocumentCss(doc, assets, baseDir);
  const els = findSlideElements(doc);

  let slides: Slide[] = [];

  if (els.length >= 1) {
    slides = els.map((el, i) => fidelitySlideFromElement(el, i, css, assets, baseDir));
  } else if (doc.body) {
    // Single-page / heading-split fallback
    const headings = Array.from(doc.body.querySelectorAll("h1, h2"));
    if (headings.length >= 2) {
      headings.forEach((h, i) => {
        const wrap = doc.createElement("section");
        wrap.className = "slide imported-heading-slide";
        wrap.appendChild(h.cloneNode(true));
        let n = h.nextElementSibling;
        while (n && !/^H[12]$/i.test(n.tagName)) {
          wrap.appendChild(n.cloneNode(true));
          n = n.nextElementSibling;
        }
        slides.push(fidelitySlideFromElement(wrap, i, css, assets, baseDir));
      });
    } else {
      const bodyClone = doc.body.cloneNode(true) as Element;
      bodyClone.querySelectorAll("script").forEach((s) => s.remove());
      rewriteMediaInElement(bodyClone, assets, baseDir);
      const single = emptySlide("html");
      single.id = newId("slide");
      single.layout = "html";
      single.title = doc.title || fileName?.replace(/\.[^.]+$/, "") || "Imported HTML";
      single.htmlMarkup = bodyClone.innerHTML;
      single.htmlCss = css;
      single.bullets = [];
      slides = [single];
    }
  }

  if (!slides.length) return { ok: false, error: "No slides found in that HTML" };

  const stats = countImageStats(slides);
  const title =
    doc.title ||
    fileName?.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") ||
    slides[0]?.title ||
    "Imported deck";

  const deck = createDeck(title, "", "signal", slides, {
    fidelity: true,
    sharedCss: css,
  });

  // preserved only when every slide has markup AND no unresolved local assets
  const preserved =
    slides.every((s) => s.layout === "html" && !!s.htmlMarkup) && stats.imagesMissing === 0;

  return {
    ok: true,
    deck,
    ...stats,
    preserved,
    source: els.length ? "sections" : "body",
  };
}

function looksLikeSourceProject(files: VirtualFile[]): boolean {
  const paths = files.map((f) => (f.path || f.name).replace(/\\/g, "/").toLowerCase());
  const hasPkg = paths.some((p) => p.endsWith("package.json") || p.endsWith("/package.json"));
  const hasSrcApp =
    paths.some((p) => /\/src\/(main|app)\.(t|j)sx?$/.test(p) || p.endsWith("src/main.tsx")) ||
    paths.some((p) => p.endsWith("vite.config.ts") || p.endsWith("vite.config.js"));
  return hasPkg && hasSrcApp;
}

function scoreDeckHtml(name: string, path: string, text: string): number {
  const base = name.toLowerCase();
  const depth = path.split("/").filter(Boolean).length;
  let s = 100 - depth;

  if (isSpaShellHtml(text)) return -10_000;
  if (looksLikeJsBundledShellText(text)) s -= 500;

  // DesignCanvas / Christman authored decks
  if (/\.dc\.html$/i.test(base)) s += 120;
  if (/partnership|pitch|deck|slides|presentation|case/i.test(base)) s += 40;
  if (/backup|print-|easel|canvas\.dc/i.test(base)) s -= 40;

  // index.html is only good when it is actually the deck (has sections)
  if (base === "index.html") {
    s += /<section\b/i.test(text) || /data-label=/i.test(text) ? 60 : -80;
  }

  if (/<section[^>]*data-label=/i.test(text)) s += 80;
  if ((text.match(/<section\b/gi) || []).length >= 2) s += 50;

  return s;
}

/** Local media paths referenced by HTML (uploads/foo.jpg, ./shot.png, …). */
function localMediaRefsInHtml(html: string): string[] {
  const refs = new Set<string>();
  const take = (raw: string) => {
    const u = raw.trim().replace(/^['"]|['"]$/g, "");
    if (!u || /^(data:|blob:|https?:|\/\/|#)/i.test(u)) return;
    if (!isMediaName(u) && !/\.(png|jpe?g|gif|webp|svg|mp4|webm)/i.test(u)) return;
    refs.add(u.replace(/^\.\//, ""));
  };
  for (const m of html.matchAll(/(?:src|poster)=["']([^"']+)["']/gi)) take(m[1] || "");
  for (const m of html.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) take(m[1] || "");
  return [...refs];
}

/** Import from a package of virtual files (folder pick or expanded zip). */
export async function importFromPackage(
  files: VirtualFile[],
): Promise<ImportResult> {
  if (looksLikeSourceProject(files)) {
    return {
      ok: false,
      error:
        "That zip is the Pitchcraft app source (package.json + src/), not a slide deck. Zip your slide HTML together with its uploads/images folder.",
    };
  }

  const htmls = files.filter((f) => /\.html?$/i.test(f.name) || /\.html?$/i.test(f.path));
  const mediaFiles = files.filter((f) => isMediaName(f.name) || isMediaName(f.path));

  if (!htmls.length) {
    return {
      ok: false,
      error:
        "No HTML file in that package. Zip your deck HTML (e.g. TCAP_Nebius_Partner_Case.html) together with the uploads folder of pictures.",
    };
  }

  // Read + score every HTML; skip SPA shells and rank real decks first.
  const ranked: { file: VirtualFile; text: string; score: number }[] = [];
  for (const f of htmls) {
    try {
      const text = await f.data.text();
      ranked.push({ file: f, text, score: scoreDeckHtml(f.name, f.path, text) });
    } catch {
      /* skip unreadable */
    }
  }

  ranked.sort((a, b) => b.score - a.score);
  const best = ranked.find((r) => r.score > -1000);

  if (!best) {
    if (ranked.some((r) => isSpaShellHtml(r.text))) {
      return {
        ok: false,
        error:
          "That package only has an app shell (Vite/React index.html), not slides. Zip the authored deck HTML + images.",
      };
    }
    return { ok: false, error: "No usable slide HTML found in that package" };
  }

  const htmlFile = best.file;
  let text = best.text;
  const localRefs = localMediaRefsInHtml(text);

  const assets = await import("./media").then((m) => m.buildAssetMap(files));
  const cssMap = await import("./media").then((m) => m.buildCssMap(files));
  const dir = htmlDirOf(htmlFile.path);

  // Inline local stylesheets from the package
  text = text.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch?.[1]) return tag;
    const href = hrefMatch[1];
    if (/^https?:\/\//i.test(href) || href.startsWith("//")) return tag;
    const css =
      cssMap.get(href) ||
      cssMap.get(href.replace(/^\.\//, "")) ||
      cssMap.get(href.split("/").pop() || "") ||
      [...cssMap.entries()].find(
        ([k]) => k.endsWith(href.replace(/^\.\//, "")) || k.endsWith(href.split("/").pop() || ""),
      )?.[1];
    if (!css) return tag;
    const rewritten = rewriteCssUrls(css, assets, dir);
    return `<style data-inlined-from="${href}">\n${rewritten}\n</style>`;
  });

  const result = importHtmlString(text, {
    fileName: htmlFile.name,
    assets,
    htmlPath: htmlFile.path,
  });

  // Keep the deck even when photos are missing — UI will ask for the uploads folder next.
  if (result.ok && localRefs.length >= 2 && mediaFiles.length === 0) {
    return {
      ...result,
      source: `${result.source}+needs-media`,
    };
  }

  return result;
}

/**
 * Second step for HTML-only packages: same HTML + a folder/zip of pictures.
 */
export async function importHtmlPlusMedia(
  html: { text: string; fileName: string; htmlPath?: string },
  mediaFiles: VirtualFile[],
): Promise<ImportResult> {
  const htmlVirtual: VirtualFile = {
    name: html.fileName,
    path: html.htmlPath || html.fileName,
    data: new Blob([html.text], { type: "text/html" }),
  };
  return importFromPackage([htmlVirtual, ...mediaFiles]);
}
