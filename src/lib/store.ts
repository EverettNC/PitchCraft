import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { idbStorage } from "./idb-storage";
import {
  createDeck,
  emptyObject,
  emptySlide,
  newId,
  seedFamilyStage,
  type Deck,
  type ObjectType,
  type StageBg,
  type StageObject,
  type StageSlide,
} from "./types";

type State = {
  decks: Deck[];
  hydrated: boolean;
  /** Undo stacks per deck id */
  past: Record<string, StageSlide[][]>;
  future: Record<string, StageSlide[][]>;
  setHydrated: () => void;
  seedDemo: () => void;
  addDeck: (deck: Deck) => void;
  deleteDeck: (id: string) => void;
  updateDeckMeta: (id: string, patch: Partial<Pick<Deck, "title" | "description">>) => void;
  /** Commit a full slides rewrite with undo history */
  commitSlides: (deckId: string, slides: StageSlide[], coalesceKey?: string) => void;
  addSlide: (deckId: string, afterIndex?: number) => string;
  removeSlide: (deckId: string, slideId: string) => void;
  duplicateSlide: (deckId: string, slideId: string) => void;
  reorderSlides: (deckId: string, from: number, to: number) => void;
  setSlideBg: (deckId: string, slideId: string, bg: StageBg) => void;
  renameSlide: (deckId: string, slideId: string, name: string) => void;
  addObject: (deckId: string, slideId: string, type: ObjectType, at?: { x: number; y: number }) => string;
  updateObject: (deckId: string, slideId: string, objectId: string, patch: Partial<StageObject>, coalesceKey?: string) => void;
  removeObject: (deckId: string, slideId: string, objectId: string) => void;
  duplicateObject: (deckId: string, slideId: string, objectId: string) => void;
  bringFront: (deckId: string, slideId: string, objectId: string) => void;
  sendBack: (deckId: string, slideId: string, objectId: string) => void;
  undo: (deckId: string) => void;
  redo: (deckId: string) => void;
  getDeck: (id: string) => Deck | undefined;
};

const lastCoalesce: Record<string, { key: string; t: number }> = {};

function touch(deck: Deck): Deck {
  return { ...deck, updatedAt: Date.now() };
}

function mapDeck(decks: Deck[], id: string, fn: (d: Deck) => Deck): Deck[] {
  return decks.map((d) => (d.id === id ? touch(fn(d)) : d));
}

function pushHistory(
  past: Record<string, StageSlide[][]>,
  deckId: string,
  slides: StageSlide[],
  coalesceKey?: string,
): Record<string, StageSlide[][]> {
  const now = Date.now();
  const prev = lastCoalesce[deckId];
  const stack = past[deckId] || [];
  if (coalesceKey && prev && prev.key === coalesceKey && now - prev.t < 700) {
    lastCoalesce[deckId] = { key: coalesceKey, t: now };
    return past;
  }
  lastCoalesce[deckId] = { key: coalesceKey || "", t: now };
  return { ...past, [deckId]: [...stack, slides].slice(-60) };
}

export const useDeckStore = create<State>()(
  persist(
    (set, get) => ({
      decks: [],
      hydrated: false,
      past: {},
      future: {},
      setHydrated: () => set({ hydrated: true }),
      getDeck: (id) => get().decks.find((d) => d.id === id),

      seedDemo: () => {
        if (get().decks.length) return;
        set({ decks: [seedFamilyStage()] });
      },

      addDeck: (deck) => set((s) => ({ decks: [deck, ...s.decks] })),
      deleteDeck: (id) =>
        set((s) => ({
          decks: s.decks.filter((d) => d.id !== id),
          past: { ...s.past, [id]: [] },
          future: { ...s.future, [id]: [] },
        })),

      updateDeckMeta: (id, patch) =>
        set((s) => ({
          decks: mapDeck(s.decks, id, (d) => ({ ...d, ...patch })),
        })),

      commitSlides: (deckId, slides, coalesceKey) =>
        set((s) => {
          const deck = s.decks.find((d) => d.id === deckId);
          if (!deck) return s;
          return {
            past: pushHistory(s.past, deckId, deck.slides, coalesceKey),
            future: { ...s.future, [deckId]: [] },
            decks: mapDeck(s.decks, deckId, (d) => ({ ...d, slides })),
          };
        }),

      addSlide: (deckId, afterIndex) => {
        const id = newId("slide");
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return id;
        const slide = emptySlide(`Slide ${deck.slides.length + 1}`);
        slide.id = id;
        const slides = [...deck.slides];
        const idx = afterIndex === undefined ? slides.length : afterIndex + 1;
        slides.splice(idx, 0, slide);
        get().commitSlides(deckId, slides);
        return id;
      },

      removeSlide: (deckId, slideId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck || deck.slides.length <= 1) return;
        get().commitSlides(
          deckId,
          deck.slides.filter((sl) => sl.id !== slideId),
        );
      },

      duplicateSlide: (deckId, slideId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        const i = deck.slides.findIndex((sl) => sl.id === slideId);
        if (i < 0) return;
        const src = deck.slides[i]!;
        const copy: StageSlide = {
          ...JSON.parse(JSON.stringify(src)),
          id: newId("slide"),
          name: `${src.name} copy`,
          objects: src.objects.map((o) => ({ ...o, id: newId("obj") })),
        };
        const slides = [...deck.slides];
        slides.splice(i + 1, 0, copy);
        get().commitSlides(deckId, slides);
      },

      reorderSlides: (deckId, from, to) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        const slides = [...deck.slides];
        const [item] = slides.splice(from, 1);
        if (!item) return;
        slides.splice(to, 0, item);
        get().commitSlides(deckId, slides);
      },

      setSlideBg: (deckId, slideId, bg) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) => (sl.id === slideId ? { ...sl, bg } : sl)),
        );
      },

      renameSlide: (deckId, slideId, name) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) => (sl.id === slideId ? { ...sl, name } : sl)),
          `rename-${slideId}`,
        );
      },

      addObject: (deckId, slideId, type, at) => {
        const obj = emptyObject(type, at);
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return obj.id;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) =>
            sl.id === slideId ? { ...sl, objects: [...sl.objects, obj] } : sl,
          ),
        );
        return obj.id;
      },

      updateObject: (deckId, slideId, objectId, patch, coalesceKey) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) =>
            sl.id !== slideId
              ? sl
              : {
                  ...sl,
                  objects: sl.objects.map((o) => (o.id === objectId ? { ...o, ...patch } : o)),
                },
          ),
          coalesceKey || `obj-${objectId}`,
        );
      },

      removeObject: (deckId, slideId, objectId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) =>
            sl.id === slideId ? { ...sl, objects: sl.objects.filter((o) => o.id !== objectId) } : sl,
          ),
        );
      },

      duplicateObject: (deckId, slideId, objectId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) => {
            if (sl.id !== slideId) return sl;
            const src = sl.objects.find((o) => o.id === objectId);
            if (!src) return sl;
            const copy = { ...src, id: newId("obj"), x: src.x + 24, y: src.y + 24 };
            return { ...sl, objects: [...sl.objects, copy] };
          }),
        );
      },

      bringFront: (deckId, slideId, objectId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) => {
            if (sl.id !== slideId) return sl;
            const obj = sl.objects.find((o) => o.id === objectId);
            if (!obj) return sl;
            return { ...sl, objects: [...sl.objects.filter((o) => o.id !== objectId), obj] };
          }),
        );
      },

      sendBack: (deckId, slideId, objectId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return;
        get().commitSlides(
          deckId,
          deck.slides.map((sl) => {
            if (sl.id !== slideId) return sl;
            const obj = sl.objects.find((o) => o.id === objectId);
            if (!obj) return sl;
            return { ...sl, objects: [obj, ...sl.objects.filter((o) => o.id !== objectId)] };
          }),
        );
      },

      undo: (deckId) =>
        set((s) => {
          const stack = s.past[deckId] || [];
          if (!stack.length) return s;
          const deck = s.decks.find((d) => d.id === deckId);
          if (!deck) return s;
          const prev = stack[stack.length - 1]!;
          return {
            past: { ...s.past, [deckId]: stack.slice(0, -1) },
            future: { ...s.future, [deckId]: [...(s.future[deckId] || []), deck.slides].slice(-60) },
            decks: mapDeck(s.decks, deckId, (d) => ({ ...d, slides: prev })),
          };
        }),

      redo: (deckId) =>
        set((s) => {
          const stack = s.future[deckId] || [];
          if (!stack.length) return s;
          const deck = s.decks.find((d) => d.id === deckId);
          if (!deck) return s;
          const next = stack[stack.length - 1]!;
          return {
            future: { ...s.future, [deckId]: stack.slice(0, -1) },
            past: { ...s.past, [deckId]: [...(s.past[deckId] || []), deck.slides].slice(-60) },
            decks: mapDeck(s.decks, deckId, (d) => ({ ...d, slides: next })),
          };
        }),
    }),
    {
      name: "christman-stage-v1",
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ decks: s.decks }),
      onRehydrateStorage: () => (state, error) => {
        if (error) console.warn("[stage] rehydrate failed", error);
        useDeckStore.getState().setHydrated();
        state?.setHydrated();
      },
    },
  ),
);

// re-export helpers used by App
export { createDeck, emptySlide };
