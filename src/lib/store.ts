import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { idbStorage } from "./idb-storage";
import {
  createDeck,
  emptySlide,
  type Deck,
  type Slide,
  type SlideLayout,
  type ThemeId,
} from "./types";

type State = {
  decks: Deck[];
  hydrated: boolean;
  setHydrated: () => void;
  addDeck: (deck: Deck) => void;
  importDeck: (deck: Deck) => void;
  deleteDeck: (id: string) => void;
  duplicateDeck: (id: string) => Deck | null;
  updateDeckMeta: (
    id: string,
    patch: Partial<Pick<Deck, "title" | "description" | "sharedCss" | "fidelity">>,
  ) => void;
  setTheme: (id: string, theme: ThemeId) => void;
  setSlides: (id: string, slides: Slide[]) => void;
  addSlide: (deckId: string, layout?: SlideLayout, afterIndex?: number) => void;
  removeSlide: (deckId: string, slideId: string) => void;
  duplicateSlide: (deckId: string, slideId: string) => void;
  updateSlide: (deckId: string, slideId: string, patch: Partial<Slide>) => void;
  reorderSlides: (deckId: string, from: number, to: number) => void;
  getDeck: (id: string) => Deck | undefined;
  seedDemo: () => void;
};

function touch(deck: Deck): Deck {
  return { ...deck, updatedAt: Date.now() };
}

export const useDeckStore = create<State>()(
  persist(
    (set, get) => ({
      decks: [],
      hydrated: false,
      setHydrated: () => set({ hydrated: true }),
      getDeck: (id) => get().decks.find((d) => d.id === id),

      addDeck: (deck) => set((s) => ({ decks: [deck, ...s.decks] })),
      importDeck: (deck) => set((s) => ({ decks: [deck, ...s.decks] })),

      deleteDeck: (id) => set((s) => ({ decks: s.decks.filter((d) => d.id !== id) })),

      duplicateDeck: (id) => {
        const src = get().decks.find((d) => d.id === id);
        if (!src) return null;
        const copy = createDeck(
          `${src.title} (copy)`,
          src.description,
          src.theme,
          src.slides.map((sl) => ({ ...sl, id: `slide_${Math.random().toString(36).slice(2, 10)}` })),
          { fidelity: src.fidelity, sharedCss: src.sharedCss },
        );
        set((s) => ({ decks: [copy, ...s.decks] }));
        return copy;
      },

      updateDeckMeta: (id, patch) =>
        set((s) => ({
          decks: s.decks.map((d) => (d.id === id ? touch({ ...d, ...patch }) : d)),
        })),

      setTheme: (id, theme) =>
        set((s) => ({
          decks: s.decks.map((d) => (d.id === id ? touch({ ...d, theme }) : d)),
        })),

      setSlides: (id, slides) =>
        set((s) => ({
          decks: s.decks.map((d) => (d.id === id ? touch({ ...d, slides }) : d)),
        })),

      addSlide: (deckId, layout = "bullets", afterIndex) =>
        set((s) => ({
          decks: s.decks.map((d) => {
            if (d.id !== deckId) return d;
            const slide = emptySlide(d.fidelity ? "html" : layout);
            if (d.fidelity) {
              slide.htmlMarkup = `<section class="slide"><h2>New slide</h2></section>`;
            }
            const slides = [...d.slides];
            const idx = afterIndex === undefined ? slides.length : afterIndex + 1;
            slides.splice(idx, 0, slide);
            return touch({ ...d, slides });
          }),
        })),

      removeSlide: (deckId, slideId) =>
        set((s) => ({
          decks: s.decks.map((d) => {
            if (d.id !== deckId || d.slides.length <= 1) return d;
            return touch({ ...d, slides: d.slides.filter((sl) => sl.id !== slideId) });
          }),
        })),

      duplicateSlide: (deckId, slideId) =>
        set((s) => ({
          decks: s.decks.map((d) => {
            if (d.id !== deckId) return d;
            const i = d.slides.findIndex((sl) => sl.id === slideId);
            if (i < 0) return d;
            const copy = {
              ...d.slides[i]!,
              id: `slide_${Math.random().toString(36).slice(2, 10)}`,
            };
            const slides = [...d.slides];
            slides.splice(i + 1, 0, copy);
            return touch({ ...d, slides });
          }),
        })),

      updateSlide: (deckId, slideId, patch) =>
        set((s) => ({
          decks: s.decks.map((d) => {
            if (d.id !== deckId) return d;
            return touch({
              ...d,
              slides: d.slides.map((sl) => (sl.id === slideId ? { ...sl, ...patch } : sl)),
            });
          }),
        })),

      reorderSlides: (deckId, from, to) =>
        set((s) => ({
          decks: s.decks.map((d) => {
            if (d.id !== deckId) return d;
            const slides = [...d.slides];
            const [item] = slides.splice(from, 1);
            if (!item) return d;
            slides.splice(to, 0, item);
            return touch({ ...d, slides });
          }),
        })),

      seedDemo: () => {
        if (get().decks.length) return;
        const s1 = emptySlide("title");
        s1.title = "Pitch like you mean it.";
        s1.subtitle = "Christman AI · decks that hit";
        s1.body = "Build it here. Import only when it stays true.";
        const s2 = emptySlide("bullets");
        s2.title = "What this is";
        s2.bullets = [
          "Native slides you control",
          "Honest HTML import — no false fidelity claims",
          "Present mode, export, done",
        ];
        const deck = createDeck("Welcome to Pitchcraft", "Your first deck", "voltage", [s1, s2]);
        set({ decks: [deck] });
      },
    }),
    {
      // v3 → IndexedDB (fidelity imports with data: images exceed localStorage)
      name: "pitchcraft-decks-v3",
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ decks: s.decks }),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn("[pitchcraft] rehydrate failed", error);
        }
        // Always clear the loading gate — even if storage was empty or failed.
        useDeckStore.getState().setHydrated();
        state?.setHydrated();
      },
    },
  ),
);
