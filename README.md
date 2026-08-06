# PitchCraft

Fidelity-first pitch deck builder for **The Christman AI Project**.

Build native slides in-app, or import authored HTML decks (zip with HTML + `uploads/` media). Present mode, export, and honest image handling — no false “full fidelity” claims when pictures are missing.

## Quick start

```bash
npm install
npm run dev
```

Open **http://localhost:8080**

```bash
npm run build    # production build
npm run preview  # preview production build
```

## Import a deck

1. Zip your slide **HTML together with** the `uploads/` (or images) folder it references.
2. **Import** → choose that zip.
3. **Present** → arrow keys / space.

HTML-only zips load slides but will prompt for a photos folder if local `uploads/` paths are unresolved.

## Stack

- React 19 + Vite + TypeScript
- Zustand (persisted via IndexedDB for large fidelity imports)
- JSZip for package import

## Preflight (Python modules)

```bash
python christman_preflight.py
```

## License / ownership

© The Christman AI Project · Luma Cognify AI  
Patent Pending TCAP-2026-001
