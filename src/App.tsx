import { useEffect, useMemo, useRef, useState } from "react";
import { FileCode2, FolderOpen, Plus, Play, Upload, ChevronLeft, ChevronRight, Trash2, Copy, Download, ArrowLeft } from "lucide-react";
import { SlideView } from "./components/SlideView";
import {
  extractPendingHtml,
  finishWithMedia,
  importDeckFiles,
  type PendingHtmlImport,
} from "./lib/import-files";
import { useDeckStore } from "./lib/store";
import { createDeck, emptySlide, THEMES, type Deck, type ThemeId } from "./lib/types";

type View =
  | { name: "home" }
  | { name: "edit"; deckId: string }
  | { name: "present"; deckId: string };

export default function App() {
  const hydrated = useDeckStore((s) => s.hydrated);
  const decks = useDeckStore((s) => s.decks);
  const seedDemo = useDeckStore((s) => s.seedDemo);
  const [view, setView] = useState<View>({ name: "home" });

  useEffect(() => {
    if (hydrated) seedDemo();
  }, [hydrated, seedDemo]);

  // Fail-open if IndexedDB rehydrate never finishes (private mode, blocked storage).
  useEffect(() => {
    if (hydrated) return;
    const t = window.setTimeout(() => {
      if (!useDeckStore.getState().hydrated) {
        useDeckStore.getState().setHydrated();
      }
    }, 2500);
    return () => window.clearTimeout(t);
  }, [hydrated]);

  if (!hydrated) {
    return (
      <div className="app-shell" style={{ placeItems: "center", display: "grid" }}>
        <p className="muted">Loading Pitchcraft…</p>
      </div>
    );
  }

  if (view.name === "present") {
    return <PresentView deckId={view.deckId} onExit={() => setView({ name: "edit", deckId: view.deckId })} />;
  }

  if (view.name === "edit") {
    return (
      <EditorView
        deckId={view.deckId}
        onBack={() => setView({ name: "home" })}
        onPresent={() => setView({ name: "present", deckId: view.deckId })}
      />
    );
  }

  return (
    <HomeView
      decks={decks}
      onOpen={(id) => setView({ name: "edit", deckId: id })}
      onPresent={(id) => setView({ name: "present", deckId: id })}
    />
  );
}

function HomeView({
  decks,
  onOpen,
  onPresent,
}: {
  decks: Deck[];
  onOpen: (id: string) => void;
  onPresent: (id: string) => void;
}) {
  const addDeck = useDeckStore((s) => s.addDeck);
  const importDeck = useDeckStore((s) => s.importDeck);
  const deleteDeck = useDeckStore((s) => s.deleteDeck);
  const [importOpen, setImportOpen] = useState(false);
  const sorted = useMemo(() => [...decks].sort((a, b) => b.updatedAt - a.updatedAt), [decks]);

  return (
    <div className="app-shell">
      <header style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "1rem 1.25rem", borderBottom: "1px solid var(--border)" }}>
        <strong style={{ letterSpacing: "-0.02em" }}>Pitchcraft</strong>
        <span className="badge badge-accent">Rebuild</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: "0.5rem" }}>
          <button type="button" className="btn btn-sm" onClick={() => setImportOpen(true)}>
            <Upload size={14} /> Import
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              const deck = createDeck("New deck", "", "voltage", [emptySlide("title"), emptySlide("bullets")]);
              addDeck(deck);
              onOpen(deck.id);
            }}
          >
            <Plus size={14} /> New deck
          </button>
        </div>
      </header>

      <main style={{ width: "min(1100px, 100%)", margin: "0 auto", padding: "2rem 1.25rem", flex: 1 }}>
        <section style={{ marginBottom: "2.5rem", maxWidth: 640 }}>
          <div className="badge badge-accent" style={{ marginBottom: "0.75rem" }}>Christman AI Project</div>
          <h1 style={{ margin: "0 0 0.75rem", fontSize: "clamp(2rem, 5vw, 3.25rem)", letterSpacing: "-0.04em", lineHeight: 1.05 }}>
            Pitch like you mean it.
          </h1>
          <p className="muted" style={{ margin: "0 0 1.25rem", fontSize: "1.05rem" }}>
            Build decks in-app. Import HTML only when the stage can show what you authored — every slide, no false claims.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const deck = createDeck("New deck", "", "voltage", [emptySlide("title"), emptySlide("bullets")]);
                addDeck(deck);
                onOpen(deck.id);
              }}
            >
              <Plus size={16} /> Create a deck
            </button>
            <button type="button" className="btn" onClick={() => setImportOpen(true)}>
              <Upload size={16} /> Import deck
            </button>
          </div>
        </section>

        <section>
          <div style={{ marginBottom: "1rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Your library</h2>
            <p className="subtle" style={{ margin: "0.25rem 0 0", fontSize: "0.85rem" }}>Saved here in this browser.</p>
          </div>

          {sorted.length === 0 ? (
            <div className="card" style={{ padding: "3rem 1.5rem", textAlign: "center" }}>
              <p style={{ margin: 0 }}>No decks yet</p>
              <p className="muted" style={{ margin: "0.35rem 0 1rem", fontSize: "0.9rem" }}>Create one, or import a zip of HTML + images.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "0.85rem", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
              {sorted.map((deck) => (
                <article key={deck.id} className="card">
                  <button type="button" onClick={() => onOpen(deck.id)} style={{ display: "block", width: "100%", border: 0, padding: 0, background: "transparent" }}>
                    <SlideView slide={deck.slides[0]!} themeId={deck.theme} sharedCss={deck.sharedCss} />
                  </button>
                  <div style={{ padding: "0.85rem" }}>
                    <div style={{ fontWeight: 600, marginBottom: "0.2rem" }}>{deck.title}</div>
                    <div className="subtle" style={{ fontSize: "0.75rem", marginBottom: "0.75rem" }}>
                      {deck.slides.length} slides{deck.fidelity ? " · imported HTML" : ` · ${THEMES[deck.theme].name}`}
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => onOpen(deck.id)}>Edit</button>
                      <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => onPresent(deck.id)}>
                        <Play size={14} /> Present
                      </button>
                      <button type="button" className="btn btn-sm btn-icon" aria-label="Delete" onClick={() => deleteDeck(deck.id)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {importOpen ? (
        <ImportDialog
          onClose={() => setImportOpen(false)}
          onImported={(deck) => {
            importDeck(deck);
            setImportOpen(false);
            onOpen(deck.id);
          }}
        />
      ) : null}
    </div>
  );
}

function ImportDialog({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (deck: Deck) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const mediaFolderRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingHtmlImport | null>(null);

  const run = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    setBusy(true);
    setMessage(null);
    try {
      // Step 2: user is attaching photos for a held HTML package
      if (pending) {
        const result = await finishWithMedia(pending, files);
        if (result.ok === false) {
          setMessage(result.error);
          return;
        }
        setPending(null);
        if (result.imagesMissing > 0) {
          setMessage(
            `Loaded ${result.deck.slides.length} slides · ${result.imagesFound} pictures in · ${result.imagesMissing} still missing.`,
          );
        }
        onImported(result.deck);
        return;
      }

      const result = await importDeckFiles(files);
      if (result.ok === false) {
        setMessage(result.error);
        return;
      }

      // HTML-only package: hold HTML and ask for uploads folder (your real zip workflow)
      if (result.imagesFound === 0 && result.imagesMissing > 0) {
        const held = await extractPendingHtml(files);
        if (held) {
          setPending({
            ...held,
            slideCount: result.deck.slides.length,
            localMediaRefs: result.imagesMissing,
          });
          setMessage(
            `Got ${result.deck.slides.length} slides from ${held.fileName}. Photos are not inside that zip — click “Choose photos folder” and pick your uploads folder (the one next to the HTML on disk).`,
          );
          return; // do not open incomplete deck yet
        }
      }

      if (result.imagesMissing > 0) {
        setMessage(
          `Imported ${result.deck.slides.length} slides. ${result.imagesMissing} local image path(s) still unresolved.`,
        );
      }
      onImported(result.deck);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/quota/i.test(msg)) {
        setMessage("Deck is too large for browser storage. Try again after a refresh.");
      } else {
        setMessage(msg || "Could not import that package");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} style={{ width: "min(480px, 100%)" }}>
        <h2 style={{ margin: "0 0 0.35rem", fontSize: "1.15rem" }}>Import a deck</h2>
        <p className="muted" style={{ margin: "0 0 1rem", fontSize: "0.9rem" }}>
          {pending
            ? "Step 2 — attach the photos folder that belongs with this HTML."
            : "Step 1 — your zip or HTML. If pictures live in a separate uploads folder, we’ll ask for that next."}
        </p>

        <div
          className={`dropzone ${drag ? "active" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void run(e.dataTransfer.files);
          }}
        >
          <Upload size={28} style={{ color: "var(--accent)", marginBottom: "0.5rem" }} />
          <div style={{ fontWeight: 600 }}>
            {busy ? "Working…" : pending ? "Drop photos folder / zip here" : "Drop your deck zip / HTML here"}
          </div>
          <p className="subtle" style={{ margin: "0.35rem 0 0", fontSize: "0.8rem" }}>
            {pending
              ? `Holding: ${pending.fileName} · ${pending.slideCount || "?"} slides`
              : "Example: TCAP_Nebius_Partner_Case.html.zip"}
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginTop: "0.85rem" }}>
          {!pending ? (
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Upload size={14} /> Choose zip / HTML
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => folderRef.current?.click()}>
                <FolderOpen size={14} /> Choose folder
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => mediaFolderRef.current?.click()}
              >
                <FolderOpen size={14} /> Choose photos folder
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  setMessage(null);
                }}
              >
                Cancel attach
              </button>
            </>
          )}
        </div>

        {message ? (
          <p style={{ marginTop: "0.85rem", padding: "0.65rem 0.75rem", borderRadius: 10, fontSize: "0.8rem", border: "1px solid color-mix(in oklab, #ffb020 35%, transparent)", color: "#ffb020" }}>
            {message}
          </p>
        ) : null}

        <p className="subtle" style={{ margin: "0.85rem 0 0", fontSize: "0.75rem" }}>
          <FileCode2 size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
          Your HTML zip + the uploads folder on disk (same pictures the browser uses when you open the HTML).
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".html,.htm,.zip,text/html,application/zip,application/x-zip-compressed"
          hidden
          onChange={(e) => {
            void run(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={folderRef}
          type="file"
          // @ts-expect-error directory picker
          webkitdirectory=""
          multiple
          hidden
          onChange={(e) => {
            void run(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={mediaFolderRef}
          type="file"
          // @ts-expect-error directory picker
          webkitdirectory=""
          multiple
          hidden
          onChange={(e) => {
            void run(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function EditorView({
  deckId,
  onBack,
  onPresent,
}: {
  deckId: string;
  onBack: () => void;
  onPresent: () => void;
}) {
  const deck = useDeckStore((s) => s.decks.find((d) => d.id === deckId));
  const updateDeckMeta = useDeckStore((s) => s.updateDeckMeta);
  const setTheme = useDeckStore((s) => s.setTheme);
  const updateSlide = useDeckStore((s) => s.updateSlide);
  const addSlide = useDeckStore((s) => s.addSlide);
  const removeSlide = useDeckStore((s) => s.removeSlide);
  const duplicateSlide = useDeckStore((s) => s.duplicateSlide);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (!deck) return;
    if (!activeId || !deck.slides.some((s) => s.id === activeId)) {
      setActiveId(deck.slides[0]?.id ?? null);
    }
  }, [deck, activeId]);

  if (!deck) {
    return (
      <div className="app-shell" style={{ placeItems: "center", display: "grid", gap: "0.75rem" }}>
        <p>Deck not found</p>
        <button type="button" className="btn" onClick={onBack}>Back</button>
      </div>
    );
  }

  const activeIndex = deck.slides.findIndex((s) => s.id === activeId);
  const active = deck.slides[activeIndex] ?? deck.slides[0];

  const go = (delta: number) => {
    const next = Math.min(deck.slides.length - 1, Math.max(0, activeIndex + delta));
    setActiveId(deck.slides[next]?.id ?? null);
  };

  const exportHtml = () => {
    const slidesHtml = deck.slides
      .map((s, i) => {
        if (s.layout === "html" && s.htmlMarkup) {
          return `  <section class="slide" data-index="${i}">\n${s.htmlMarkup}\n  </section>`;
        }
        return `  <section class="slide" data-index="${i}"><h2>${escapeHtml(s.title)}</h2>${s.bullets.map((b) => `<p>${escapeHtml(b)}</p>`).join("")}</section>`;
      })
      .join("\n\n");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(deck.title)}</title><style>${deck.sharedCss || ""}</style></head><body>${slidesHtml}</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${deck.title.replace(/[^\w-]+/g, "_") || "deck"}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-shell">
      <header style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.75rem 1rem", borderBottom: "1px solid var(--border)", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onBack}><ArrowLeft size={14} /> Library</button>
        <input
          className="field"
          style={{ maxWidth: 260, background: "transparent", borderColor: "transparent" }}
          value={deck.title}
          onChange={(e) => updateDeckMeta(deck.id, { title: e.target.value })}
          aria-label="Deck title"
        />
        <div style={{ marginLeft: "auto", display: "flex", gap: "0.4rem", alignItems: "center" }}>
          <button type="button" className="btn btn-sm" onClick={exportHtml}><Download size={14} /> Export</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onPresent}><Play size={14} /> Present</button>
        </div>
      </header>

      {deck.fidelity ? (
        <div style={{ padding: "0.55rem 1rem", borderBottom: "1px solid var(--border)", background: "color-mix(in oklab, var(--accent) 8%, transparent)", fontSize: "0.85rem", textAlign: "center" }}>
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>Imported HTML</span>
          {" · "}
          Original markup is shown on the stage when present. Local pictures only appear if they came with the package.
        </div>
      ) : null}

      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <aside style={{ width: 200, borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column", background: "var(--bg)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.55rem 0.65rem", borderBottom: "1px solid var(--border)" }}>
            <span className="subtle" style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>Slides</span>
            <button type="button" className="btn btn-sm btn-icon" aria-label="Add slide" onClick={() => addSlide(deck.id, deck.fidelity ? "html" : "bullets", activeIndex)}>
              <Plus size={14} />
            </button>
          </div>
          <div style={{ flex: 1, overflow: "auto", padding: "0.5rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            {deck.slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                className={`rail-item ${slide.id === active?.id ? "active" : ""}`}
                onClick={() => setActiveId(slide.id)}
              >
                <span className="subtle" style={{ fontSize: "0.7rem", minWidth: 18 }}>{index + 1}</span>
                <span style={{ fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {slide.title || "Untitled"}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <main style={{ flex: 1, minWidth: 0, padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <button type="button" className="btn btn-sm btn-icon" onClick={() => go(-1)} disabled={activeIndex <= 0}><ChevronLeft size={16} /></button>
            <span className="subtle" style={{ fontSize: "0.8rem", minWidth: 56, textAlign: "center" }}>{activeIndex + 1} / {deck.slides.length}</span>
            <button type="button" className="btn btn-sm btn-icon" onClick={() => go(1)} disabled={activeIndex >= deck.slides.length - 1}><ChevronRight size={16} /></button>
            <select
              className="field"
              style={{ width: 130, marginLeft: "auto" }}
              value={deck.theme}
              onChange={(e) => setTheme(deck.id, e.target.value as ThemeId)}
            >
              {(Object.keys(THEMES) as ThemeId[]).map((id) => (
                <option key={id} value={id}>{THEMES[id].name}</option>
              ))}
            </select>
          </div>

          {active ? (
            <div style={{ maxWidth: 900, width: "100%", margin: "0 auto" }}>
              <SlideView slide={active} themeId={deck.theme} sharedCss={deck.sharedCss} />
            </div>
          ) : null}

          {active ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", maxWidth: 900, width: "100%", margin: "0 auto" }}>
              <button type="button" className="btn btn-sm" onClick={() => duplicateSlide(deck.id, active.id)}><Copy size={14} /> Duplicate</button>
              <button type="button" className="btn btn-sm" disabled={deck.slides.length <= 1} onClick={() => removeSlide(deck.id, active.id)}><Trash2 size={14} /> Delete</button>
              {active.layout !== "html" ? (
                <input
                  className="field"
                  style={{ maxWidth: 280 }}
                  value={active.title}
                  onChange={(e) => updateSlide(deck.id, active.id, { title: e.target.value })}
                  placeholder="Slide title"
                />
              ) : (
                <span className="badge badge-accent">Original HTML slide</span>
              )}
            </div>
          ) : null}

          {active && active.layout !== "html" ? (
            <div style={{ maxWidth: 900, width: "100%", margin: "0 auto", display: "grid", gap: "0.5rem" }}>
              {(active.layout === "bullets" || active.layout === "title" || active.layout === "closing") ? (
                <textarea
                  className="field"
                  rows={4}
                  value={active.layout === "bullets" ? active.bullets.join("\n") : active.body}
                  onChange={(e) => {
                    if (active.layout === "bullets") {
                      updateSlide(deck.id, active.id, { bullets: e.target.value.split("\n") });
                    } else {
                      updateSlide(deck.id, active.id, { body: e.target.value });
                    }
                  }}
                  placeholder={active.layout === "bullets" ? "One bullet per line" : "Body"}
                />
              ) : null}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}

function PresentView({ deckId, onExit }: { deckId: string; onExit: () => void }) {
  const deck = useDeckStore((s) => s.decks.find((d) => d.id === deckId));
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setIndex((i) => Math.min((deck?.slides.length ?? 1) - 1, i + 1));
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deck, onExit]);

  if (!deck) return null;
  const slide = deck.slides[index]!;

  return (
    <div style={{ minHeight: "100vh", background: "#000", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, display: "grid", placeItems: "center", padding: "1rem" }}>
        <div style={{ width: "min(1200px, 100%)" }}>
          <SlideView slide={slide} themeId={deck.theme} sharedCss={deck.sharedCss} />
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", padding: "0.75rem", color: "#aaa", fontSize: "0.85rem" }}>
        <button type="button" className="btn btn-sm" onClick={onExit}>Exit</button>
        <span style={{ alignSelf: "center" }}>{index + 1} / {deck.slides.length} · ← → or space</span>
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
