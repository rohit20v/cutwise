# Changelog

All notable changes to CUTWISE. Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] — MVP

### Added
- Geometry engine (pure TS, `polygon-clipping`): polygon area/centroid, line–polygon chords, straight-line splitting (concave-safe, kerf-ready), rigid transforms, boolean-area validation.
- Game engine: plank-frame pieces + rigid transforms, cutting rules, vertex snapping, undo/redo, hints, scoring (500 correct + 300 cut economy + 200 material).
- PixiJS renderer: procedural oak/walnut/pine textures, shadows & thickness, saw blade, sawdust, split animation, target silhouette.
- Input: Pointer Events — saw strokes with snapping, drag, rotate handle (15° ratchet), 90° buttons, double-tap, two-finger rotate, keyboard shortcuts.
- 18 handcrafted levels in 4 categories, each with an authored solution verified by tests.
- Progression (localStorage), settings, synthesised Web Audio SFX, haptics abstraction (Capacitor-ready).
- Capacitor config, offline service worker, PWA manifest.
- Vitest unit tests (135) and Playwright e2e (mobile + desktop).
