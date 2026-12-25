# Changelog

All notable changes to CUTWISE. Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## Planned / Future (not scheduled yet)

- **Native haptics on mobile builds.** The abstraction is already in place (`src/game/platform/haptics.ts`): it auto-detects Capacitor's Haptics plugin at runtime and otherwise falls back to the Web Vibration API. To enable later: `npm i @capacitor/haptics && npx cap sync`. No code changes needed beyond that; consider tuning the impact styles per event (cut = medium, snap/fit = light, solve = success notification) once tested on real devices.
- **iOS home-screen icon:** add a 180×180 PNG `apple-touch-icon` (iOS ignores the SVG).

## [Unreleased] — 0.3.0

### Added
- **Under Par medal:** solve a level in fewer cuts than the designers' par to earn a brass medal (+150 score bonus, sticky once earned). Shown on the completion sheet, level tiles and a medal count in level select.
- **Ghost replay:** "▶ Watch my cuts" replays your own solution (cuts + placements, exactly as committed, undo-aware); "▶ Intended solution" plays the designers' solution. After the last hint, HINT becomes WATCH. Replays run in an isolated engine (your game state is untouched), with a ghosted board, animated saw and tap-to-skip.
- **Round Logs track:** a separate chapter unlocked after level 10, with its own difficulty curve. Logs are 24-gon cross-sections (vertices every 15°, matching the rotation snap, so wedges land vertex-to-vertex).
- **10 Round-log levels:** Halves, Missing Slice, Star Window, Leaf, Toadstool, Pie Chart, Heart Notch, Sawtooth, Rolling Triangle (Reuleaux), Guitar Picks — each verified at par by tests.
- End-grain log texture (irregular growth rings, heartwood/sapwood, medullary rays, drying checks, saw marks), bark rim on original log edges and light fresh-cut faces.

- **Background music (two tracks, recomposed):** "Sawdust" — lo-fi FM electric piano, C major, 72 BPM, 16 bars (Cmaj9–Am9–Dm9–G13…), soft sub bass, sparse call-and-response melody; "Dusk" — ambient pad + kalimba, 64 BPM, chords every 2 bars, no percussion. Both get a generated convolution reverb and a soft echo, loudness-matched, loop seamlessly (tails wrapped). Generated in code (no audio files): note synthesis runs in a **Web Worker** (falls back to main thread), reverb in an `OfflineAudioContext`, then a native `loop=true` buffer — no per-note scheduling and no measurable main-thread long task. Rendered once per track and cached; code-split, loaded after the first tap only if music is on. Track picker + Music slider in Settings; Music slider in the pause sheet.
- **Always-visible music button:** a fixed mute/unmute toggle pinned to the top-right on every page (and above sheets); mutes only the music and remembers the slider value. Top bars reserve its slot so nothing overlaps.

### Changed
- **Settings icon** is now a toothed gear (adapted from Lucide, ISC) instead of the sun-like glyph that read as a theme toggle.
- **Desktop backdrop redesigned ("unslopped"):** the drifting blurred planks, radial light washes, floating sawdust motes, vignette and global noise/orange-wash overlay are gone. The side margins now show real **cutting plans**: a level's target outline (dashed) and plank, with its actual solution cuts ruled in one by one in the kerf orange, captioned `No. 14  Diamond  2 cuts`, then the next plan. Plans come from the levels' authored solutions (`solutionCutChords`), so they're always true. SVG + CSS only; next plan is triggered by `animationend` (no timers/rAF); paused when hidden; static under reduced motion; ≥ 1100 px only, and lazy-loaded (3 kB chunk) so phones never download it and the initial bundle didn't grow.
- **App-wide unslop pass** (using the project-local `unslop` skill): sentence case everywhere (toolbar, eyebrows, stat labels, difficulty, settings sections — no more uppercase tracked labels); weights capped at 600 outside the wordmark; removed the glow on the wordmark kerf, the orange glow on the medal and the glow ring on the current level tile; the coach bubble no longer bobs in a loop; star/medal entrances are a short fade-scale without overshoot; no slider-thumb grow; glyph icons (▶, ⟳) replaced by line icons/words; trailing periods removed from headlines, labels, toasts and objectives; "medals: N" → "N medals"; one level-number format ("Level 1"). Fixed a level-grid overflow on narrow screens (`minmax(0, 1fr)`).
- The `unslop` skill (CC BY 4.0, Damir Sokolovsky) and the other project skills are now tracked under `.claude/skills/`. `.claude/settings.local.json` stays untracked (machine-local).
- Level labels: campaign levels keep numbers, log levels show "L1, L2…".
- **Cutting robustness:** vertices within 1e-6 of a cut line are projected onto it before splitting, so cuts aimed at corners (e.g. 30°/60° lines through rounded log vertices) never leave microscopic slivers.
- Replay ghost look uses a container tint instead of a filter (crisp at any DPR, no extra render pass).
- Engine snapshots carry the action log and piece-id counter, so replays reproduce identical piece ids after undo/redo.



### Added
- **Difficulty curve:** every level has an authored difficulty (1–10). Campaign order rises over levels 1–20, eases off for a 5-level "Tea Break" (21–25), then climbs to the finale. Enforced by a unit test.
- **Chapters** (Apprentice, Journeyman, Tea Break, Craftsman, Master) replace topic categories; level select shows a campaign difficulty sparkline and per-tile difficulty meters; the game header shows the level's difficulty.
- **22 new levels → 40 total**, each with an authored solution verified at par by the real gameplay rules:
  - Slots 19–20 (first peak): Butterfly Keys, Mitre Frame.
  - Tea Break 21–25: Kite, Ramp, Tea Tray, Flag, Arrow.
  - Craftsman 26–32: Herringbone, Tabletop, Dovetail, Shelf Bracket, Bookends, Gable, Window Sash.
  - Master 33–40: Marquetry, Keystone, Fretwork, Rose Engine, Veneer, Try Square, Mason's Mark, Grand Finale.
  - New mechanics exercised: multi-silhouette targets, mirror-image (handedness) traps, move-before-cut ordering, one cut → 3–4 pieces on concave stock.
- **Settings page** (from the home screen): master mute, Master / Effects / Saw / Interface volume sliders with audible previews, haptics, cut snapping, reset progress. The in-game pause sheet is now compact (resume / restart / levels + master volume).
- **Audio mixer:** master → sfx / saw / ui gain buses with smoothed volume changes.
- **Desktop ambient backdrop** (≥ 720 px): drifting plank silhouettes, warm light sweeps and sawdust motes. CSS compositor-only animation, no JS loop; static under `prefers-reduced-motion`; paused when the tab is hidden; not rendered on mobile.

### Changed / Performance
- Game screen (PixiJS) is lazy-loaded: initial JS chunk 563 kB → 258 kB (177 → 82 kB gzip).
- Renderer renders on demand instead of every frame (idle board ≈ 2 renders/s instead of 60); overlay, saw guide, dust and piece state redraw only when changed; no per-frame `JSON.stringify`.
- Procedural wood texture generation ~4× faster (≈ 100 ms → 24 ms per material) with visually identical output.
- Settings changes are applied instantly but persisted with a 300 ms debounce (flushed on page hide), so slider drags don't hammer storage. The page-hide flush only writes when a save is pending, so it can never overwrite newer progress (e.g. from another tab) with stale state.
- E2E suite no longer hard-codes the level count; new settings-page e2e test.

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
