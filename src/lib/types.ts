/** Pitchcraft core types — fidelity-first. */

export type ThemeId = "voltage" | "daybreak" | "signal" | "pulse" | "forge";

export type SlideLayout =
  | "title"
  | "section"
  | "bullets"
  | "two-column"
  | "metrics"
  | "quote"
  | "closing"
  | "html"; // fidelity: original authored HTML

export type Metric = { label: string; value: string };

export type Slide = {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle: string;
  body: string;
  bullets: string[];
  leftTitle: string;
  leftBody: string;
  rightTitle: string;
  rightBody: string;
  metrics: Metric[];
  quote: string;
  attribution: string;
  footer: string;
  /** Fidelity: original slide markup (section/article/div). Images must be data: or https: */
  htmlMarkup: string;
  /** Fidelity: CSS that belonged with this slide / document */
  htmlCss: string;
  backgroundImage: string;
  imageUrl: string;
  backgroundOverlay: number;
};

export type Deck = {
  id: string;
  title: string;
  description: string;
  theme: ThemeId;
  slides: Slide[];
  createdAt: number;
  updatedAt: number;
  /** True when deck came from external HTML and should render fidelity path */
  fidelity: boolean;
  /** Shared document CSS from import */
  sharedCss: string;
};

export type Theme = {
  id: ThemeId;
  name: string;
  vibe: string;
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  card: string;
};

export const THEMES: Record<ThemeId, Theme> = {
  voltage: {
    id: "voltage",
    name: "Voltage",
    vibe: "Hot mint · night",
    bg: "#07101f",
    fg: "#f4f7fb",
    muted: "#8ea0b8",
    accent: "#3dffc0",
    card: "#0f1a2e",
  },
  daybreak: {
    id: "daybreak",
    name: "Daybreak",
    vibe: "Paper · copper",
    bg: "#f7f3ec",
    fg: "#1a1410",
    muted: "#6b5e52",
    accent: "#c45c26",
    card: "#ffffff",
  },
  signal: {
    id: "signal",
    name: "Signal",
    vibe: "Teal · armor",
    bg: "#0a1628",
    fg: "#e8f1ff",
    muted: "#7a93b0",
    accent: "#2ec4b6",
    card: "#122038",
  },
  pulse: {
    id: "pulse",
    name: "Pulse",
    vibe: "Coral · charge",
    bg: "#120810",
    fg: "#fff5f8",
    muted: "#b0899a",
    accent: "#ff2d55",
    card: "#1c0f18",
  },
  forge: {
    id: "forge",
    name: "Forge",
    vibe: "Copper · steel",
    bg: "#14110e",
    fg: "#f5efe6",
    muted: "#9a8b78",
    accent: "#d4893a",
    card: "#1e1a16",
  },
};

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptySlide(layout: SlideLayout = "bullets"): Slide {
  return {
    id: newId("slide"),
    layout,
    title: "",
    subtitle: "",
    body: "",
    bullets: layout === "bullets" ? [""] : [],
    leftTitle: "",
    leftBody: "",
    rightTitle: "",
    rightBody: "",
    metrics: layout === "metrics" ? [{ label: "", value: "" }] : [],
    quote: "",
    attribution: "",
    footer: "",
    htmlMarkup: "",
    htmlCss: "",
    backgroundImage: "",
    imageUrl: "",
    backgroundOverlay: 0.35,
  };
}

export function createDeck(
  title: string,
  description = "",
  theme: ThemeId = "voltage",
  slides?: Slide[],
  opts?: { fidelity?: boolean; sharedCss?: string },
): Deck {
  const now = Date.now();
  return {
    id: newId("deck"),
    title: title || "Untitled deck",
    description,
    theme,
    slides: slides?.length ? slides : [emptySlide("title")],
    createdAt: now,
    updatedAt: now,
    fidelity: opts?.fidelity ?? false,
    sharedCss: opts?.sharedCss ?? "",
  };
}
