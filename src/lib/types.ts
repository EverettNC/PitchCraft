/** Christman Stage — freeform canvas for adults (accessible, full overlay). */

export const STAGE_W = 1280;
export const STAGE_H = 720;

export type ObjectType = "text" | "box" | "image" | "video";

export type StageObject = {
  id: string;
  type: ObjectType;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  fill: string;
  textColor: string;
  fontSize: number;
  radius: number;
  /** image/video source (data: or https: or /media/…) */
  src: string;
  fileName: string;
  muted: boolean;
  loop: boolean;
};

export type StageBg =
  | { kind: "none" }
  | { kind: "color"; color: string }
  | { kind: "image"; src: string }
  | { kind: "video"; src: string; muted: boolean; loop: boolean; poster?: string };

export type StageSlide = {
  id: string;
  name: string;
  objects: StageObject[];
  /** Full-bleed stage underlay (video/image/color) — the “full overlay” path */
  bg: StageBg;
};

export type Deck = {
  id: string;
  title: string;
  description: string;
  slides: StageSlide[];
  createdAt: number;
  updatedAt: number;
};

export const PALETTE: { hex: string; name: string }[] = [
  { hex: "#05060A", name: "Onyx" },
  { hex: "#0A0E1A", name: "Deep navy" },
  { hex: "#12161F", name: "Slate" },
  { hex: "#F4F6FA", name: "Soft white" },
  { hex: "#0084FF", name: "Electric blue" },
  { hex: "#00F5FF", name: "Cyan" },
  { hex: "#2EE6D6", name: "Teal" },
  { hex: "#3DFFC0", name: "Mint" },
  { hex: "#FFB800", name: "Amber" },
  { hex: "#E8B86E", name: "Gold" },
  { hex: "#FF6A2C", name: "Copper" },
  { hex: "#FF2D55", name: "Hot" },
  { hex: "#5BE881", name: "Green" },
];

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyObject(type: ObjectType, at?: { x: number; y: number }): StageObject {
  const id = newId("obj");
  const sizes: Record<ObjectType, [number, number]> = {
    text: [420, 90],
    box: [280, 180],
    image: [360, 240],
    video: [480, 270],
  };
  const [w, h] = sizes[type];
  const x = at?.x ?? Math.round(STAGE_W / 2 - w / 2);
  const y = at?.y ?? Math.round(STAGE_H / 2 - h / 2);
  const base: StageObject = {
    id,
    type,
    x: Math.max(8, Math.min(x, STAGE_W - w - 8)),
    y: Math.max(8, Math.min(y, STAGE_H - h - 8)),
    w,
    h,
    text: type === "text" ? "Tap to type" : type === "box" ? "" : "",
    fill: type === "box" ? "#2EE6D6" : type === "text" ? "transparent" : "#000000",
    textColor: type === "box" ? "#05060A" : "#F4F6FA",
    fontSize: type === "text" ? 42 : 22,
    radius: type === "text" ? 0 : 16,
    src: "",
    fileName: "",
    muted: true,
    loop: true,
  };
  return base;
}

export function emptySlide(name = "Slide"): StageSlide {
  return {
    id: newId("slide"),
    name,
    objects: [],
    bg: { kind: "color", color: "#0A0E1A" },
  };
}

export function createDeck(title: string, description = "", slides?: StageSlide[]): Deck {
  const now = Date.now();
  return {
    id: newId("deck"),
    title: title || "Untitled stage",
    description,
    slides: slides?.length ? slides : [emptySlide("Opening")],
    createdAt: now,
    updatedAt: now,
  };
}

/** First-run family stage: full CHEFSTAGE overlay + flair copy. */
export function seedFamilyStage(): Deck {
  const slide1 = emptySlide("Chef Stage");
  slide1.bg = {
    kind: "video",
    src: "/media/CHEFSTAGE.mp4",
    muted: true,
    loop: true,
    poster: "/media/CHEFSTAGE-poster.jpg",
  };
  slide1.objects = [
    {
      ...emptyObject("text", { x: 64, y: 48 }),
      w: 720,
      h: 100,
      text: "This stage is ours.",
      fontSize: 52,
      textColor: "#F4F6FA",
      fill: "transparent",
    },
    {
      ...emptyObject("text", { x: 64, y: 150 }),
      w: 640,
      h: 80,
      text: "Christman family · full overlay · build what you need",
      fontSize: 24,
      textColor: "#E8B86E",
      fill: "transparent",
    },
    {
      ...emptyObject("box", { x: 64, y: 520 }),
      w: 420,
      h: 120,
      fill: "color-mix(in oklab, #05060A 72%, transparent)",
      text: "Drag · resize · present",
      textColor: "#3DFFC0",
      fontSize: 22,
      radius: 18,
    },
  ];

  const slide2 = emptySlide("Your words");
  slide2.bg = { kind: "color", color: "#05060A" };
  slide2.objects = [
    {
      ...emptyObject("text", { x: 100, y: 200 }),
      w: 1080,
      h: 120,
      text: "Add text. Drop a photo. Lay video under everything.",
      fontSize: 40,
      textColor: "#F4F6FA",
    },
    {
      ...emptyObject("text", { x: 100, y: 340 }),
      w: 900,
      h: 80,
      text: "Built for adults. Loud when you want it. Calm when you need it.",
      fontSize: 26,
      textColor: "#8ea0b8",
    },
  ];

  return createDeck(
    "Family Stage",
    "For Everett and the adult kids — full overlay, freeform, Christman flair.",
    [slide1, slide2],
  );
}
