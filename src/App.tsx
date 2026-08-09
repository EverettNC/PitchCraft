import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import soulforge from "./assets/brand/soulforge.jpg";
import { StageCanvas } from "./components/StageCanvas";
import { saveMedia } from "./lib/media-store";
import { createDeck, useDeckStore } from "./lib/store";
import {
  emptySlide,
  PALETTE,
  type Deck,
  type ObjectType,
  type StageBg,
  type StageObject,
  type StageSlide,
} from "./lib/types";
import { useResolvedMedia } from "./lib/useResolvedMedia";

type View =
  | { name: "home" }
  | { name: "edit"; deckId: string; slideId?: string }
  | { name: "present"; deckId: string; slideId?: string };

export default function App() {
  const hydrated = useDeckStore((s) => s.hydrated);
  const decks = useDeckStore((s) => s.decks);
  const seedDemo = useDeckStore((s) => s.seedDemo);
  const [view, setView] = useState<View>({ name: "home" });

  useEffect(() => {
    if (hydrated) seedDemo();
  }, [hydrated, seedDemo]);

  useEffect(() => {
    if (hydrated) return;
    const t = window.setTimeout(() => {
      if (!useDeckStore.getState().hydrated) useDeckStore.getState().setHydrated();
    }, 2500);
    return () => window.clearTimeout(t);
  }, [hydrated]);

  if (!hydrated) {
    return (
      <div className="app-shell boot">
        <p className="muted">Igniting Christman Stage…</p>
      </div>
    );
  }

  if (view.name === "present") {
    return (
      <PresentView
        deckId={view.deckId}
        startSlideId={view.slideId}
        onExit={(slideId) => setView({ name: "edit", deckId: view.deckId, slideId })}
      />
    );
  }

  if (view.name === "edit") {
    return (
      <EditorView
        deckId={view.deckId}
        initialSlideId={view.slideId}
        onBack={() => setView({ name: "home" })}
        onPresent={(slideId) => setView({ name: "present", deckId: view.deckId, slideId })}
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
  const deleteDeck = useDeckStore((s) => s.deleteDeck);
  const sorted = useMemo(() => [...decks].sort((a, b) => b.updatedAt - a.updatedAt), [decks]);

  return (
    <div className="app-shell home-shell">
      <div className="home-hero">
        <img src={soulforge} alt="" className="home-hero-img" />
        <div className="home-hero-veil" />
        <div className="home-hero-copy">
          <div className="badge badge-accent">Christman AI Project</div>
          <h1>Christman Stage</h1>
          <p>
            Freeform slides for adults — full-bleed video under your words, big targets, read-aloud,
            your flair. Built for Everett and the adult kids.
          </p>
          <div className="home-actions">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => {
                const d = createDeck("New stage", "Family stage");
                // Open with chef full-overlay ready on first slide
                const s = emptySlide("Opening");
                s.bg = {
                  kind: "video",
                  src: "/media/CHEFSTAGE.mp4",
                  muted: true,
                  loop: true,
                  poster: "/media/CHEFSTAGE-poster.jpg",
                };
                d.slides = [s];
                addDeck(d);
                onOpen(d.id);
              }}
            >
              <Plus size={18} /> New stage with full overlay
            </button>
            <button
              type="button"
              className="btn btn-lg"
              onClick={() => {
                const d = createDeck("Blank stage", "");
                addDeck(d);
                onOpen(d.id);
              }}
            >
              Blank stage
            </button>
          </div>
        </div>
      </div>

      <main className="home-library">
        <h2>Your stages</h2>
        <p className="subtle">Saved in this browser · private to this machine</p>
        {sorted.length === 0 ? (
          <div className="card empty-card">No stages yet. Start one above.</div>
        ) : (
          <div className="deck-grid">
            {sorted.map((deck) => (
              <article key={deck.id} className="card deck-card">
                <button type="button" className="deck-thumb" onClick={() => onOpen(deck.id)}>
                  <SlideThumb slide={deck.slides[0]!} />
                </button>
                <div className="deck-card-body">
                  <div className="deck-card-title">{deck.title}</div>
                  <div className="subtle">{deck.slides.length} slides</div>
                  <div className="deck-card-actions">
                    <button type="button" className="btn btn-sm" onClick={() => onOpen(deck.id)}>
                      Open
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => onPresent(deck.id)}>
                      <Play size={14} /> Present
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      aria-label="Delete stage"
                      onClick={() => {
                        if (confirm(`Delete “${deck.title}”?`)) deleteDeck(deck.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function SlideThumb({ slide }: { slide: StageSlide }) {
  const bg = slide.bg;
  const imageSrc = bg.kind === "image" ? bg.src : "";
  const posterSrc =
    bg.kind === "video" ? bg.poster || (bg.src.startsWith("/media/") ? "/media/CHEFSTAGE-poster.jpg" : "") : "";
  const resolvedImage = useResolvedMedia(imageSrc);
  const resolvedPoster = useResolvedMedia(posterSrc);

  return (
    <div className="thumb-stage">
      {bg.kind === "color" ? <div className="thumb-fill" style={{ background: bg.color }} /> : null}
      {bg.kind === "image" && resolvedImage ? <img src={resolvedImage} alt="" /> : null}
      {bg.kind === "video" ? (
        resolvedPoster ? (
          <img src={resolvedPoster} alt="" />
        ) : (
          <div className="thumb-fill" style={{ background: "#000" }} />
        )
      ) : null}
      {bg.kind === "none" ? <div className="thumb-fill" style={{ background: "#0A0E1A" }} /> : null}
      <div className="thumb-label">{slide.objects.length} pieces</div>
    </div>
  );
}

function EditorView({
  deckId,
  initialSlideId,
  onBack,
  onPresent,
}: {
  deckId: string;
  initialSlideId?: string;
  onBack: () => void;
  onPresent: (slideId?: string) => void;
}) {
  const deck = useDeckStore((s) => s.decks.find((d) => d.id === deckId));
  const updateDeckMeta = useDeckStore((s) => s.updateDeckMeta);
  const addSlide = useDeckStore((s) => s.addSlide);
  const removeSlide = useDeckStore((s) => s.removeSlide);
  const duplicateSlide = useDeckStore((s) => s.duplicateSlide);
  const reorderSlides = useDeckStore((s) => s.reorderSlides);
  const addObject = useDeckStore((s) => s.addObject);
  const updateObject = useDeckStore((s) => s.updateObject);
  const removeObject = useDeckStore((s) => s.removeObject);
  const duplicateObject = useDeckStore((s) => s.duplicateObject);
  const bringFront = useDeckStore((s) => s.bringFront);
  const sendBack = useDeckStore((s) => s.sendBack);
  const setSlideBg = useDeckStore((s) => s.setSlideBg);
  const undo = useDeckStore((s) => s.undo);
  const redo = useDeckStore((s) => s.redo);
  const past = useDeckStore((s) => s.past[deckId]?.length || 0);
  const future = useDeckStore((s) => s.future[deckId]?.length || 0);

  const [activeId, setActiveId] = useState<string | null>(initialSlideId ?? null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [snap, setSnap] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileTarget, setFileTarget] = useState<"bg-video" | "bg-image" | "obj-image" | "obj-video" | null>(null);

  // Re-enter editor from Present on the slide you left
  useEffect(() => {
    if (!deck || !initialSlideId) return;
    if (deck.slides.some((s) => s.id === initialSlideId)) setActiveId(initialSlideId);
  }, [initialSlideId]); // eslint-disable-line react-hooks/exhaustive-deps -- only when present hands back a slide

  useEffect(() => {
    if (!deck) return;
    if (!activeId || !deck.slides.some((s) => s.id === activeId)) {
      setActiveId(deck.slides[0]?.id ?? null);
    }
  }, [deck, activeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo(deckId);
        else undo(deckId);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "y") {
        e.preventDefault();
        redo(deckId);
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId && activeId) {
          e.preventDefault();
          removeObject(deckId, activeId, selectedId);
          setSelectedId(null);
        }
      }
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deckId, activeId, selectedId, undo, redo, removeObject]);

  if (!deck) {
    return (
      <div className="app-shell boot">
        <p>Stage not found</p>
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  const activeIndex = deck.slides.findIndex((s) => s.id === activeId);
  const active = deck.slides[activeIndex] ?? deck.slides[0];
  const selected = active?.objects.find((o) => o.id === selectedId) || null;

  const speakSlide = () => {
    try {
      window.speechSynthesis.cancel();
      const parts = (active?.objects || [])
        .filter((o) => o.type === "text" || o.type === "box")
        .map((o) => o.text)
        .filter(Boolean);
      const u = new SpeechSynthesisUtterance(parts.join(". ") || "This slide is empty.");
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  };

  const onFile = async (files: FileList | null) => {
    if (!files?.length || !active || !fileTarget) return;
    const file = files[0]!;
    try {
      // Durable idb: ref — survives refresh (blob: URLs do not)
      const src = await saveMedia(file, file.name);
      if (fileTarget === "bg-video") {
        setSlideBg(deck.id, active.id, {
          kind: "video",
          src,
          muted: true,
          loop: true,
        });
      } else if (fileTarget === "bg-image") {
        setSlideBg(deck.id, active.id, { kind: "image", src });
      } else if (fileTarget === "obj-image" && selectedId) {
        updateObject(deck.id, active.id, selectedId, { src, fileName: file.name });
      } else if (fileTarget === "obj-video" && selectedId) {
        updateObject(deck.id, active.id, selectedId, { src, fileName: file.name });
      }
    } catch (err) {
      console.warn("[stage] media save failed", err);
      window.alert("Could not save that media in this browser. Try a smaller file.");
    } finally {
      setFileTarget(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const add = (type: ObjectType) => {
    if (!active) return;
    const id = addObject(deck.id, active.id, type);
    setSelectedId(id);
  };

  return (
    <div className="app-shell editor-shell">
      <header className="editor-top">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Library
        </button>
        <input
          className="field deck-title-field"
          value={deck.title}
          onChange={(e) => updateDeckMeta(deck.id, { title: e.target.value })}
          aria-label="Stage title"
        />
        <div className="editor-top-actions">
          <button type="button" className="btn btn-sm" disabled={!past} onClick={() => undo(deck.id)} aria-label="Undo">
            <Undo2 size={16} />
          </button>
          <button type="button" className="btn btn-sm" disabled={!future} onClick={() => redo(deck.id)} aria-label="Redo">
            <Redo2 size={16} />
          </button>
          <button type="button" className="btn btn-sm" onClick={speakSlide} aria-label="Read this slide">
            <Volume2 size={16} /> Read slide
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onPresent(active?.id)}
          >
            <Play size={16} /> Present
          </button>
        </div>
      </header>

      <div className="editor-body">
        {/* Tools */}
        <aside className="tool-rail" aria-label="Add to stage">
          <div className="tool-rail-label">Add</div>
          <button type="button" className="tool-btn" onClick={() => add("text")}>
            <Type size={20} /> Text
          </button>
          <button type="button" className="tool-btn" onClick={() => add("box")}>
            <Square size={20} /> Box
          </button>
          <button type="button" className="tool-btn" onClick={() => add("image")}>
            <ImageIcon size={20} /> Picture
          </button>
          <button type="button" className="tool-btn" onClick={() => add("video")}>
            <Video size={20} /> Video
          </button>
          <div className="tool-rail-label" style={{ marginTop: "auto" }}>
            Stage
          </div>
          <button
            type="button"
            className="tool-btn"
            onClick={() => {
              setFileTarget("bg-video");
              fileRef.current?.click();
            }}
          >
            <Layers size={20} /> Full video
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => {
              setSlideBg(deck.id, active.id, {
                kind: "video",
                src: "/media/CHEFSTAGE.mp4",
                muted: true,
                loop: true,
                poster: "/media/CHEFSTAGE-poster.jpg",
              });
            }}
          >
            <Play size={20} /> Chef overlay
          </button>
          <label className="tool-check">
            <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid
          </label>
          <label className="tool-check">
            <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} /> Snap
          </label>
        </aside>

        {/* Canvas */}
        <main className="editor-canvas">
          {active ? (
            <StageCanvas
              slide={active}
              selectedId={selectedId}
              onSelect={setSelectedId}
              showGrid={showGrid}
              snap={snap}
              onPatchObject={(id, patch, key) => updateObject(deck.id, active.id, id, patch, key)}
            />
          ) : null}
          <div className="canvas-hint">
            Drag to move · corners to resize · full video sits under everything · Delete removes selection
          </div>
        </main>

        {/* Inspector */}
        <aside className="inspector" aria-label="Selected item">
          {!selected ? (
            <div className="inspector-empty">
              <strong>Nothing selected</strong>
              <p className="muted">Tap a piece on the stage, or set the full-stage background below.</p>
              {active ? <BgEditor bg={active.bg} onChange={(bg) => setSlideBg(deck.id, active.id, bg)} onPickVideo={() => { setFileTarget("bg-video"); fileRef.current?.click(); }} onPickImage={() => { setFileTarget("bg-image"); fileRef.current?.click(); }} onChef={() => setSlideBg(deck.id, active.id, { kind: "video", src: "/media/CHEFSTAGE.mp4", muted: true, loop: true, poster: "/media/CHEFSTAGE-poster.jpg" })} /> : null}
            </div>
          ) : (
            <ObjectInspector
              obj={selected}
              onPatch={(patch) => updateObject(deck.id, active.id, selected.id, patch)}
              onDuplicate={() => duplicateObject(deck.id, active.id, selected.id)}
              onDelete={() => {
                removeObject(deck.id, active.id, selected.id);
                setSelectedId(null);
              }}
              onFront={() => bringFront(deck.id, active.id, selected.id)}
              onBack={() => sendBack(deck.id, active.id, selected.id)}
              onPickMedia={() => {
                setFileTarget(selected.type === "video" ? "obj-video" : "obj-image");
                fileRef.current?.click();
              }}
            />
          )}
        </aside>
      </div>

      {/* Slide strip */}
      <footer className="slide-strip">
        <div className="slide-strip-list">
          {deck.slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              className={`strip-item ${slide.id === active?.id ? "active" : ""}`}
              onClick={() => {
                setActiveId(slide.id);
                setSelectedId(null);
              }}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/slide-index", String(index))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = Number(e.dataTransfer.getData("text/slide-index"));
                if (!Number.isNaN(from) && from !== index) reorderSlides(deck.id, from, index);
              }}
            >
              <span className="strip-num">{index + 1}</span>
              <SlideThumb slide={slide} />
            </button>
          ))}
        </div>
        <div className="slide-strip-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const id = addSlide(deck.id, activeIndex);
              setActiveId(id);
              setSelectedId(null);
            }}
          >
            <Plus size={14} /> Add slide
          </button>
          {active ? (
            <>
              <button type="button" className="btn btn-sm" onClick={() => duplicateSlide(deck.id, active.id)}>
                <Copy size={14} /> Dup
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={deck.slides.length <= 1}
                aria-label="Delete slide"
                onClick={() => removeSlide(deck.id, active.id)}
              >
                <Trash2 size={14} />
              </button>
            </>
          ) : null}
        </div>
      </footer>

      <input
        ref={fileRef}
        type="file"
        hidden
        accept={
          fileTarget === "bg-video" || fileTarget === "obj-video"
            ? "video/*"
            : "image/*"
        }
        onChange={(e) => void onFile(e.target.files)}
      />
    </div>
  );
}

function BgEditor({
  bg,
  onChange,
  onPickVideo,
  onPickImage,
  onChef,
}: {
  bg: StageBg;
  onChange: (bg: StageBg) => void;
  onPickVideo: () => void;
  onPickImage: () => void;
  onChef: () => void;
}) {
  return (
    <div className="bg-editor">
      <h3>Full stage background</h3>
      <p className="subtle">This is the full overlay — video or image under every piece.</p>
      <div className="chip-row">
        <button type="button" className={`chip ${bg.kind === "color" || bg.kind === "none" ? "chip-active" : ""}`} onClick={() => onChange({ kind: "color", color: "#0A0E1A" })}>
          Color
        </button>
        <button type="button" className={`chip ${bg.kind === "image" ? "chip-active" : ""}`} onClick={onPickImage}>
          Picture
        </button>
        <button type="button" className={`chip ${bg.kind === "video" ? "chip-active" : ""}`} onClick={onPickVideo}>
          Video
        </button>
        <button type="button" className="chip chip-hot" onClick={onChef}>
          CHEFSTAGE
        </button>
      </div>
      {(bg.kind === "color" || bg.kind === "none") && (
        <div className="swatch-row">
          {PALETTE.map((p) => (
            <button
              key={p.hex}
              type="button"
              className="swatch"
              title={p.name}
              aria-label={p.name}
              style={{ background: p.hex }}
              onClick={() => onChange({ kind: "color", color: p.hex })}
            />
          ))}
        </div>
      )}
      {bg.kind === "video" && (
        <label className="tool-check">
          <input
            type="checkbox"
            checked={bg.muted}
            onChange={(e) => onChange({ ...bg, muted: e.target.checked })}
          />
          Mute stage video
        </label>
      )}
    </div>
  );
}

function ObjectInspector({
  obj,
  onPatch,
  onDuplicate,
  onDelete,
  onFront,
  onBack,
  onPickMedia,
}: {
  obj: StageObject;
  onPatch: (p: Partial<StageObject>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onFront: () => void;
  onBack: () => void;
  onPickMedia: () => void;
}) {
  return (
    <div className="obj-inspector">
      <div className="inspector-head">
        <strong>You picked · {obj.type}</strong>
        <span className="badge badge-accent">{Math.round(obj.w)}×{Math.round(obj.h)}</span>
      </div>

      {(obj.type === "text" || obj.type === "box") && (
        <>
          <label className="field-label">
            Words
            <textarea
              className="field"
              rows={4}
              value={obj.text}
              onChange={(e) => onPatch({ text: e.target.value })}
            />
          </label>
          <label className="field-label">
            Word size
            <input
              className="field"
              type="range"
              min={14}
              max={96}
              value={obj.fontSize}
              onChange={(e) => onPatch({ fontSize: Number(e.target.value) })}
            />
          </label>
          <div className="field-label">Word color</div>
          <div className="swatch-row">
            {PALETTE.map((p) => (
              <button
                key={p.hex}
                type="button"
                className="swatch"
                title={p.name}
                aria-label={`Word color ${p.name}`}
                style={{ background: p.hex }}
                onClick={() => onPatch({ textColor: p.hex })}
              />
            ))}
          </div>
          {obj.type === "box" && (
            <>
              <div className="field-label">Box color</div>
              <div className="swatch-row">
                {PALETTE.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    className="swatch"
                    title={p.name}
                    aria-label={`Box color ${p.name}`}
                    style={{ background: p.hex }}
                    onClick={() => onPatch({ fill: p.hex })}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {(obj.type === "image" || obj.type === "video") && (
        <div className="media-block">
          <p className="muted" style={{ margin: "0 0 0.5rem" }}>
            {obj.fileName || (obj.src ? "Media attached" : "No media yet")}
          </p>
          <button type="button" className="btn btn-sm" onClick={onPickMedia}>
            Choose from device
          </button>
          {obj.type === "video" && (
            <label className="tool-check" style={{ marginTop: "0.75rem" }}>
              <input type="checkbox" checked={obj.muted} onChange={(e) => onPatch({ muted: e.target.checked })} />
              {obj.muted ? <><VolumeX size={14} /> Muted</> : <><Volume2 size={14} /> Sound on</>}
            </label>
          )}
        </div>
      )}

      <div className="field-label">Arrange</div>
      <div className="chip-row">
        <button type="button" className="btn btn-sm" onClick={onDuplicate}><Copy size={14} /> Copy</button>
        <button type="button" className="btn btn-sm" onClick={onFront}>Front</button>
        <button type="button" className="btn btn-sm" onClick={onBack}>Back</button>
        <button type="button" className="btn btn-sm" onClick={onDelete}><Trash2 size={14} /> Delete</button>
      </div>
    </div>
  );
}

function PresentView({
  deckId,
  startSlideId,
  onExit,
}: {
  deckId: string;
  startSlideId?: string;
  onExit: (slideId?: string) => void;
}) {
  const deck = useDeckStore((s) => s.decks.find((d) => d.id === deckId));
  const startIndex = (() => {
    if (!deck || !startSlideId) return 0;
    const i = deck.slides.findIndex((s) => s.id === startSlideId);
    return i >= 0 ? i : 0;
  })();
  const [index, setIndex] = useState(startIndex);

  useEffect(() => {
    setIndex(startIndex);
  }, [startIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit(deck?.slides[index]?.id);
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
  }, [deck, onExit, index]);

  if (!deck) return null;
  const slide = deck.slides[index]!;

  const leave = () => onExit(slide?.id);

  return (
    <div className="present-shell">
      <StageCanvas
        slide={slide}
        selectedId={null}
        onSelect={() => {}}
        onPatchObject={() => {}}
        editable={false}
        showGrid={false}
      />
      <div className="present-bar">
        <button type="button" className="btn btn-sm" onClick={leave}>
          Leave show
        </button>
        <span>
          {index + 1} / {deck.slides.length} · ← → or space
        </span>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          <button type="button" className="btn btn-sm" disabled={index <= 0} onClick={() => setIndex((i) => i - 1)}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={index >= deck.slides.length - 1}
            onClick={() => setIndex((i) => i + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
