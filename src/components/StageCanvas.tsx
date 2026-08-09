import { useCallback, useEffect, useRef, useState } from "react";
import { useResolvedMedia } from "../lib/useResolvedMedia";
import { STAGE_H, STAGE_W, type StageObject, type StageSlide } from "../lib/types";

type DragMode =
  | null
  | { kind: "move"; id: string; ox: number; oy: number; sx: number; sy: number }
  | { kind: "resize"; id: string; corner: string; ox: number; oy: number; ow: number; oh: number; sx: number; sy: number };

type Props = {
  slide: StageSlide;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPatchObject: (id: string, patch: Partial<StageObject>, coalesceKey?: string) => void;
  editable?: boolean;
  showGrid?: boolean;
  snap?: boolean;
  className?: string;
};

const MIN = 36;

function snapVal(v: number, on: boolean) {
  if (!on) return v;
  const g = 20;
  return Math.round(v / g) * g;
}

export function StageCanvas({
  slide,
  selectedId,
  onSelect,
  onPatchObject,
  editable = true,
  showGrid = true,
  snap = false,
  className,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const drag = useRef<DragMode>(null);
  const liveRef = useRef<Record<string, Partial<StageObject>>>({});
  const [live, setLive] = useState<Record<string, Partial<StageObject>>>({});
  const onPatchRef = useRef(onPatchObject);
  onPatchRef.current = onPatchObject;

  const setLiveBoth = (next: Record<string, Partial<StageObject>>) => {
    liveRef.current = next;
    setLive(next);
  };

  // Fit design canvas into host
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const s = Math.min(r.width / STAGE_W, r.height / STAGE_H);
      setScale(s > 0 ? s : 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clientToStage = useCallback(
    (clientX: number, clientY: number) => {
      const el = hostRef.current;
      if (!el) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      const stagePxW = STAGE_W * scale;
      const stagePxH = STAGE_H * scale;
      const ox = r.left + (r.width - stagePxW) / 2;
      const oy = r.top + (r.height - stagePxH) / 2;
      return {
        x: (clientX - ox) / scale,
        y: (clientY - oy) / scale,
      };
    },
    [scale],
  );

  useEffect(() => {
    if (!editable) return;
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const p = clientToStage(e.clientX, e.clientY);
      if (d.kind === "move") {
        const nx = snapVal(d.ox + (p.x - d.sx), snap);
        const ny = snapVal(d.oy + (p.y - d.sy), snap);
        setLiveBoth({ ...liveRef.current, [d.id]: { ...liveRef.current[d.id], x: nx, y: ny } });
      } else {
        let x = d.ox;
        let y = d.oy;
        let w = d.ow;
        let h = d.oh;
        const dx = p.x - d.sx;
        const dy = p.y - d.sy;
        if (d.corner.includes("e")) w = Math.max(MIN, d.ow + dx);
        if (d.corner.includes("s")) h = Math.max(MIN, d.oh + dy);
        if (d.corner.includes("w")) {
          w = Math.max(MIN, d.ow - dx);
          x = d.ox + (d.ow - w);
        }
        if (d.corner.includes("n")) {
          h = Math.max(MIN, d.oh - dy);
          y = d.oy + (d.oh - h);
        }
        w = snapVal(w, snap);
        h = snapVal(h, snap);
        x = snapVal(x, snap);
        y = snapVal(y, snap);
        setLiveBoth({ ...liveRef.current, [d.id]: { ...liveRef.current[d.id], x, y, w, h } });
      }
    };
    const onUp = () => {
      const d = drag.current;
      if (!d) return;
      const final = liveRef.current[d.id];
      if (final) onPatchRef.current(d.id, final, `drag-${d.id}`);
      setLiveBoth({});
      drag.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [editable, clientToStage, snap]);

  const merged = (o: StageObject): StageObject => ({ ...o, ...(live[o.id] || {}) });

  const bg = slide.bg;

  return (
    <div
      ref={hostRef}
      className={`stage-host ${className || ""}`}
      onPointerDown={(e) => {
        if (!editable) return;
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.stageRoot) {
          onSelect(null);
        }
      }}
    >
      <div
        className="stage-board"
        data-stage-root="1"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `scale(${scale})`,
          background:
            bg.kind === "color"
              ? bg.color
              : bg.kind === "none"
                ? "#0A0E1A"
                : "#000",
        }}
      >
        {/* Full overlay underlay (resolves idb: media after reload) */}
        {bg.kind === "image" && bg.src ? <StageImage src={bg.src} className="stage-underlay" /> : null}
        {bg.kind === "video" && bg.src ? (
          <StageVideo
            src={bg.src}
            poster={bg.poster}
            className="stage-underlay"
            muted={bg.muted}
            loop={bg.loop}
            autoPlay
            playsInline
          />
        ) : null}

        {showGrid && editable ? <div className="stage-grid" aria-hidden /> : null}

        {slide.objects.map((raw) => {
          const o = merged(raw);
          const selected = o.id === selectedId;
          return (
            <div
              key={o.id}
              className={`stage-obj ${selected ? "selected" : ""} type-${o.type}`}
              style={{
                left: o.x,
                top: o.y,
                width: o.w,
                height: o.h,
                borderRadius: o.radius,
                background:
                  o.type === "box" || o.type === "text"
                    ? o.fill === "transparent"
                      ? "transparent"
                      : o.fill
                    : o.type === "video"
                      ? "#000"
                      : "transparent",
                color: o.textColor,
                fontSize: o.fontSize,
              }}
              onPointerDown={(e) => {
                if (!editable) return;
                e.stopPropagation();
                onSelect(o.id);
                const p = clientToStage(e.clientX, e.clientY);
                drag.current = {
                  kind: "move",
                  id: o.id,
                  ox: o.x,
                  oy: o.y,
                  sx: p.x,
                  sy: p.y,
                };
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
            >
              {o.type === "text" || o.type === "box" ? (
                <div
                  className="stage-obj-text"
                  contentEditable={editable && selected}
                  suppressContentEditableWarning
                  style={{ color: o.textColor, fontSize: o.fontSize }}
                  onPointerDown={(e) => {
                    // allow caret when already selected
                    if (selected) e.stopPropagation();
                  }}
                  onBlur={(e) => {
                    const text = e.currentTarget.innerText;
                    if (text !== o.text) onPatchObject(o.id, { text });
                  }}
                >
                  {o.text}
                </div>
              ) : null}

              {o.type === "image" && o.src ? (
                <StageImage src={o.src} className="stage-media" />
              ) : null}
              {o.type === "image" && !o.src ? (
                <div className="stage-media-empty">Drop a picture or pick one in the side panel</div>
              ) : null}

              {o.type === "video" && o.src ? (
                <StageVideo
                  src={o.src}
                  className="stage-media"
                  muted={o.muted}
                  loop={o.loop}
                  autoPlay
                  playsInline
                  controls={selected}
                />
              ) : null}
              {o.type === "video" && !o.src ? (
                <div className="stage-media-empty">Pick a video in the side panel</div>
              ) : null}

              {editable && selected
                ? (["nw", "ne", "sw", "se"] as const).map((corner) => (
                    <span
                      key={corner}
                      className={`handle handle-${corner}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const p = clientToStage(e.clientX, e.clientY);
                        drag.current = {
                          kind: "resize",
                          id: o.id,
                          corner,
                          ox: o.x,
                          oy: o.y,
                          ow: o.w,
                          oh: o.h,
                          sx: p.x,
                          sy: p.y,
                        };
                      }}
                    />
                  ))
                : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StageImage({ src, className }: { src: string; className?: string }) {
  const url = useResolvedMedia(src);
  if (!url) return null;
  return <img className={className} src={url} alt="" draggable={false} />;
}

function StageVideo({
  src,
  poster,
  className,
  muted,
  loop,
  autoPlay,
  playsInline,
  controls,
}: {
  src: string;
  poster?: string;
  className?: string;
  muted?: boolean;
  loop?: boolean;
  autoPlay?: boolean;
  playsInline?: boolean;
  controls?: boolean;
}) {
  const url = useResolvedMedia(src);
  const posterUrl = useResolvedMedia(poster);
  if (!url) return null;
  return (
    <video
      className={className}
      src={url}
      poster={posterUrl || undefined}
      muted={muted}
      loop={loop}
      autoPlay={autoPlay}
      playsInline={playsInline}
      controls={controls}
    />
  );
}
