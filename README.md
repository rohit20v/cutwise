# CUTWISE

**Cut smart. Waste less.**

CUTWISE is a mobile-first 2D wood-cutting geometry puzzle. Each level gives you a plank and a
target outline. Saw the plank with straight cuts, then move and rotate the pieces until they
fill the outline exactly. Use as few cuts as you can.

## Features

- Free-angle straight saw cuts with live, snapped cut preview
- Move, drag and rotate pieces (15° ratchet, 90° quick turns, two-finger rotate)
- Exact polygon geometry engine: splitting, boolean ops, assembly validation
- Deterministic scoring with par cuts, star ratings and material-efficiency stats
- Campaign in four chapters (Basics, Geometry, Efficiency, Advanced) that unlock in order, with saved progress
- Procedural wood textures with continuous grain across cuts, cut effects, audio and haptics
- Undo / redo, hints, settings
- Installable PWA with offline support (production builds), plus Capacitor config for Android and iOS

## Tech stack

- React 19 + TypeScript 7
- Vite 8
- PixiJS 8 (rendering), `polygon-clipping` (boolean geometry)
- Vitest (unit tests), Playwright (end-to-end tests)
- Capacitor 9 (native Android/iOS shells)

## Project structure

```
src/
  main.tsx                 App entry (also registers the service worker)
  registerSW.ts            Production-only service worker registration
  styles/global.css
  app/                     React UI
    App.tsx
    screens/               HomeScreen, LevelSelectScreen, GameScreen
    components/            GameCanvas, CompletionSheet, SettingsSheet, Icon, Common
  hooks/useStores.ts       React bindings to the game stores
  game/                    Framework-free game code
    engine/                GameEngine, GameState, rules (cutting), scoring, solutionRunner
    geometry/              polygon, area, intersections, splitting, boolean, transforms, validation
    input/                 PointerController (unified mouse/touch/pen input)
    levels/                levelTypes, levelRegistry, levels/{basics,geometry,efficiency,advanced}.ts
    rendering/             GameRenderer, WoodRenderer, woodTextures, Effects (PixiJS)
    audio/                 AudioManager
    platform/haptics.ts    Haptics abstraction (Capacitor / Web Vibration)
    progression/           ProgressManager (unlocks, best scores)
public/
  sw.js                    Hand-written service worker
  manifest.webmanifest     PWA manifest
  icon.svg                 App icon
tests/                     Vitest unit tests
e2e/                       Playwright end-to-end tests
capacitor.config.ts        Capacitor configuration
```

## Install and run

```bash
npm install
npm run dev
```

`npm run dev` starts Vite with `--host`, so it also prints a **Network** URL
(for example `http://192.168.1.20:5173`). Open it on a phone on the same Wi-Fi/LAN to play on
a real device.

## Build

```bash
npm run build     # type-checks (tsc -b) then builds to dist/
npm run preview   # serves dist/ (also with --host)
```

The Vite `base` is `./`, so the build works from any sub-path and inside Capacitor.

## Tests

```bash
npm test            # Vitest unit tests (geometry, rules, scoring, level solvability)
npm run test:e2e    # Playwright end-to-end tests
npm run typecheck   # tsc -b
```

For a first Playwright run you may need `npx playwright install`.

## Scoring model

Scoring is explicit and deterministic (`src/game/engine/scoring.ts`).

- Validation is a hard gate: an assembly that doesn't match the target geometry scores nothing.
- For a solved level:

  ```
  score = 500                              (correct geometry)
        + 300 × min(1, parCuts / cuts)     (cut economy; full marks at or under par)
        + 200 × usedArea / plankArea       (material efficiency)
  ```

  rounded to the nearest integer.
- `waste = plankArea − usedArea` (offcuts left on the bench), `efficiency = usedArea / plankArea`.
- Stars: ★ solved · ★★ within par + 1 cut · ★★★ at or under par.
- In a valid solution `usedArea` equals the target area (within tolerance), so the minimum waste is
  set by the level design. Zero-waste levels are marked as such in the UI.

## Cutting rules

See `src/game/engine/rules.ts` (`CUT_RULES`, `cutPieces`).

- Cuts are **straight lines at any angle**: press, drag across the wood, release.
- The stroke must **fully cross** a piece to cut it (with a small leniency at the ends). A stroke
  that only partly crosses a piece leaves it as it is.
- The saw goes **straight through the whole piece**, like a real saw. A single line through a
  concave (L/U-shaped) board can produce **three or more pieces**.
- A stroke can cross several pieces. **Each piece that is split counts as one cut.**
- Pieces below a minimum area are rejected, so slivers aren't created.
- Kerf (saw blade width) is **zero by default**, which keeps puzzles exact. The geometry engine
  supports a kerf greater than zero.
- Pieces are stored in the original plank frame plus a rigid transform, so they never drift and
  the wood grain stays continuous across cuts.

## Controls

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Saw tool | Saw button | `S` |
| Move tool | Move button | `M` (or `V`) |
| Cut | (Saw) drag across the wood | — |
| Move a piece | (Move) drag the piece | — |
| Rotate freely | Drag the round rotate handle (15° ratchet) | `Q` / `E` with `Shift` (15°) |
| Rotate 90° | ⟲ / ⟳ buttons, or double-tap a piece | `Q` / `E` |
| Rotate + move | Two-finger gesture | — |
| Deselect | Tap empty space | `Esc` |
| Undo | Undo button | `Ctrl/Cmd+Z` |
| Redo | Redo button | `Shift+Ctrl/Cmd+Z` (or `Ctrl/Cmd+Y`) |

## Running on mobile

### Browser on the same network

Run `npm run dev` and open the printed Network URL on your phone. For offline play, use a
production build (`npm run build && npm run preview`) and then "Add to Home Screen".

### Native app with Capacitor

The config is in `capacitor.config.ts` (appId `com.cutwise.game`, webDir `dist`). The native
projects aren't committed yet. Generate them once:

```bash
# Android (needs Android Studio + SDK)
npm run build && npx cap add android && npx cap sync android && npx cap open android

# iOS (needs macOS with Xcode and CocoaPods)
npm run build && npx cap add ios && npx cap sync ios && npx cap open ios
```

After that, `npm run cap:android` / `npm run cap:ios` rebuild, sync and open the IDE. `npm run cap:sync`
syncs both platforms. Commit the generated `android/` and `ios/` folders. `.gitignore` already
excludes their build outputs.

### Haptics

`src/game/platform/haptics.ts` detects the platform at runtime. It uses the Capacitor Haptics
plugin when it is present in a native build, falls back to the Web Vibration API, and otherwise
does nothing. To enable native haptics:

```bash
npm install @capacitor/haptics && npx cap sync
```

No code changes are needed.

## Known limitations

- Straight cuts only (no curved cuts).
- Pieces can be rotated but not mirrored or flipped.
- Waste for a valid solution is set by the level, since used area always equals the target area.
  Scoring separates players by cut count, not by waste.
- Round logs and other curved stock aren't built yet. The geometry engine is polygon-generic, so
  they can be approximated with polygons later.
- The service worker (offline support) is registered only in production builds, and never inside
  the Capacitor native app.
