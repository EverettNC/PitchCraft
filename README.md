# Christman Stage

Freeform stage builder for **adults** — Everett and the adult kids.

Full-bleed video under your words (CHEFSTAGE-style overlay), drag/resize pieces, big targets, read-aloud, Christman flair. Not a student toy. Not a form panel.

## Run

```bash
npm install
npm run dev
```

Open **http://localhost:8080**

## What you get

- **Full stage overlay** — drop a video under everything (`CHEFSTAGE` built in)
- **Text · Box · Picture · Video** freeform objects
- **Drag / corner-resize / snap / grid**
- **Undo · Redo · Present**
- **Read this slide** (speech synthesis)
- **SoulForge-branded home** · palette from the Christman stack

## Media

Demo overlay lives at:

- `public/media/CHEFSTAGE.mp4`
- `public/media/CHEFSTAGE-poster.jpg`

Uploads (pictures / video you pick from the device) are stored in IndexedDB as durable `idb:…` refs so they survive refresh. Demo paths under `/media/` stay as plain URLs.

## Stack

React 19 + Vite + TypeScript · Zustand + IndexedDB (decks + uploaded media)

## Present

Present starts on the slide you were editing. Leave show (or Esc) returns you to that slide in the editor.

## License / ownership

© The Christman AI Project · Luma Cognify AI  
Patent Pending TCAP-2026-001
