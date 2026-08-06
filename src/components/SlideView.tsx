import { buildFidelitySrcDoc } from "../lib/html-import";
import { THEMES, type Slide, type ThemeId } from "../lib/types";

type Props = {
  slide: Slide;
  themeId: ThemeId;
  sharedCss?: string;
  className?: string;
};

/** Renders one slide. Fidelity slides use a keyed iframe so every slide remounts correctly. */
export function SlideView({ slide, themeId, sharedCss = "", className }: Props) {
  const theme = THEMES[themeId];

  if (slide.layout === "html" && slide.htmlMarkup) {
    return (
      <div className={`slide-stage ${className || ""}`}>
        <iframe
          key={slide.id}
          title={slide.title || "Slide"}
          srcDoc={buildFidelitySrcDoc(slide, sharedCss)}
          sandbox="allow-same-origin"
        />
      </div>
    );
  }

  return (
    <div
      className={`slide-stage ${className || ""}`}
      style={{
        background: slide.backgroundImage
          ? `linear-gradient(color-mix(in oklab, ${theme.bg} ${Math.round((slide.backgroundOverlay || 0.35) * 100)}%, transparent), color-mix(in oklab, ${theme.bg} ${Math.round((slide.backgroundOverlay || 0.35) * 100)}%, transparent)), url(${slide.backgroundImage}) center/cover`
          : theme.bg,
        color: theme.fg,
      }}
    >
      <div className="native-slide">
        {slide.layout === "title" && (
          <>
            <div style={{ color: theme.accent, fontSize: "0.75rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
              {slide.subtitle || "Pitchcraft"}
            </div>
            <h1 style={{ fontSize: "clamp(1.75rem, 5vw, 3rem)", maxWidth: "16ch" }}>{slide.title || "Untitled"}</h1>
            {slide.body ? <p className="muted" style={{ color: theme.muted, margin: 0, maxWidth: "42ch" }}>{slide.body}</p> : null}
          </>
        )}

        {slide.layout === "section" && (
          <>
            <div style={{ color: theme.accent, fontSize: "0.75rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>Section</div>
            <h2 style={{ fontSize: "clamp(1.5rem, 4vw, 2.5rem)" }}>{slide.title || "Section"}</h2>
            {slide.subtitle ? <p style={{ color: theme.muted, margin: 0 }}>{slide.subtitle}</p> : null}
          </>
        )}

        {(slide.layout === "bullets" || !["title", "section", "quote", "metrics", "two-column", "closing", "html"].includes(slide.layout)) && (
          <>
            <h2 style={{ fontSize: "clamp(1.25rem, 3vw, 2rem)" }}>{slide.title || "Slide"}</h2>
            {slide.subtitle ? <p style={{ color: theme.muted, margin: 0 }}>{slide.subtitle}</p> : null}
            <ul style={{ color: theme.fg }}>
              {(slide.bullets.length ? slide.bullets : [""]).filter(Boolean).map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </>
        )}

        {slide.layout === "two-column" && (
          <>
            <h2 style={{ fontSize: "clamp(1.25rem, 3vw, 2rem)" }}>{slide.title || "Two columns"}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div style={{ background: theme.card, borderRadius: 12, padding: "1rem" }}>
                <strong>{slide.leftTitle || "Left"}</strong>
                <p style={{ color: theme.muted, margin: "0.4rem 0 0" }}>{slide.leftBody}</p>
              </div>
              <div style={{ background: theme.card, borderRadius: 12, padding: "1rem" }}>
                <strong>{slide.rightTitle || "Right"}</strong>
                <p style={{ color: theme.muted, margin: "0.4rem 0 0" }}>{slide.rightBody}</p>
              </div>
            </div>
          </>
        )}

        {slide.layout === "metrics" && (
          <>
            <h2 style={{ fontSize: "clamp(1.25rem, 3vw, 2rem)" }}>{slide.title || "Metrics"}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(7rem, 1fr))", gap: "0.75rem" }}>
              {(slide.metrics.length ? slide.metrics : [{ label: "Metric", value: "—" }]).map((m, i) => (
                <div key={i} style={{ textAlign: "center", background: theme.card, borderRadius: 12, padding: "0.85rem" }}>
                  <strong style={{ display: "block", fontSize: "1.5rem", color: theme.accent }}>{m.value || "—"}</strong>
                  <span style={{ fontSize: "0.75rem", color: theme.muted, textTransform: "uppercase", letterSpacing: "0.08em" }}>{m.label}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {slide.layout === "quote" && (
          <blockquote style={{ margin: 0, fontSize: "clamp(1.1rem, 3vw, 1.6rem)", fontWeight: 500 }}>
            {slide.quote || "Quote"}
            {slide.attribution ? (
              <cite style={{ display: "block", marginTop: "0.75rem", fontSize: "0.85rem", fontStyle: "normal", color: theme.muted }}>
                — {slide.attribution}
              </cite>
            ) : null}
          </blockquote>
        )}

        {slide.layout === "closing" && (
          <>
            <h2 style={{ fontSize: "clamp(1.5rem, 4vw, 2.5rem)" }}>{slide.title || "Thank you"}</h2>
            {slide.subtitle ? <p style={{ color: theme.muted, margin: 0 }}>{slide.subtitle}</p> : null}
            {slide.body ? <p style={{ margin: 0 }}>{slide.body}</p> : null}
          </>
        )}

        {slide.imageUrl ? (
          <img src={slide.imageUrl} alt="" style={{ maxWidth: "100%", borderRadius: 12, marginTop: "0.75rem" }} />
        ) : null}

        {slide.footer ? (
          <footer style={{ marginTop: "auto", fontSize: "0.75rem", color: theme.muted }}>{slide.footer}</footer>
        ) : null}
      </div>
    </div>
  );
}
