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
- Campaign of 40 levels in five chapters (Apprentice, Journeyman, Tea Break, Craftsman, Master) that unlock in order, with saved progress
- Under Par medal: solve a level in fewer cuts than par for a brass medal and a +150 score bonus (sticky once earned); shown on the completion sheet, level tiles and in level select
- Themes: Workshop, Kyoto, Inkpop, Nordic, Arcade and Forest — unlocked with wood chips, rewarded ads, or 24-hour ad rentals
- Daily hints: 2 free per day, more via a rewarded ad or wood chips
- Optional ads (off until configured): see ADS.md
- Background music: two generated tracks (Sawdust, lo-fi electric piano; Dusk, ambient pad and kalimba), no audio files, synthesised in a Web Worker and looped natively; track picker and Music slider in Settings, plus an always-visible music mute button
- Ghost replay: "My cuts" replays your own solution, and "Solution" plays the designers' one. After the last hint, Hint becomes Watch. Replays run in an isolated engine, so your game is untouched
- Round Logs track: 10 levels that unlock after level 10, on 24-gon log cross-sections (vertices every 15°, so wedges land vertex-to-vertex), with end-grain and bark rendering
- Settings page (from the home screen): master mute, Master / Effects / Saw / Interface volume sliders with audible previews, haptics, cut snapping, reset progress
- Compact in-game pause sheet (resume / restart / levels + master volume)
- Desktop ambient backdrop (≥ 720 px): drifting plank silhouettes, light sweeps and sawdust, CSS-only, static under `prefers-reduced-motion`
- Procedural wood textures with continuous grain across cuts, cut effects, audio and haptics
- Perfect cuts and combos, a solve finish with count-ups, staggered stars, achievement toasts and a rank-up banner, plus a streak chip and haptic patterns
- Wood chips earned from clears (replays of campaign levels pay a flat amount, so grinding earns little), spent in the Workshop shop on wood species, saw blades, bench mats and sawdust colours
- Workshop rank 1–20 with titles and unlocks, 23 achievements, and a wood library of species cards
- Commissions: endless, procedurally generated and verified customer orders, some with a constraint (par cuts or zero waste)
- Time attack (3 minutes) and Rush (60 seconds of one-cut puzzles), with a Relaxed timing option that removes the clock
- Workshop Rules track: 13 levels that add jigsaw curved cuts, chisel notches, glue, grain direction, knots, two-sided pieces you can flip, and multiple planks
- Client-side level editor: draw a plank and target, playtest to verify, then play from My levels (sharing is coming soon)
- Layered music that builds as the outline fills, ducking while sawing, and new sound effects
- Undo / redo, hints
- Installable PWA with offline support (production builds), plus Capacitor config for Android and iOS

## Chapters and difficulty curve

The campaign is grouped into five chapters by position, not by topic:

| Chapter | Levels |
| --- | --- |
| Apprentice | 1–10 |
| Journeyman | 11–20 |
| Tea Break | 21–25 (a breather) |
| Craftsman | 26–32 |
| Master | 33–40 |
| Round Logs | L1–L10 (unlocked after level 10) |
| Workshop Rules | W1–W13 (unlocked at workshop rank 3) |

That makes 40 campaign levels plus 10 round-log levels, 50 in total, and 13 Workshop Rules levels
on top: 63 authored levels. The round logs are Halves, Missing Slice, Star Window, Leaf, Toadstool,
Pie Chart, Heart Notch, Sawtooth, Rolling Triangle and Guitar Picks. The Workshop Rules levels are
Wave, Floorboards, Coat Hook, Knotty Pine, Two Offcuts, Mirror Image, Puzzle Piece, Burl, Gable End,
Tenon, Battlements, Long Board and Glue-up.

Every level has an authored difficulty from 1 to 10 (halves allowed). It rises over levels 1–20,
eases off for the Tea Break, then climbs to 10 at level 40. `tests/levels/levels.test.ts` enforces
this curve and checks that every level is solved at par by its authored solution.
Chapters and difficulty are defined in `src/game/levels/levelTypes.ts`, and the order in
`src/game/levels/levelRegistry.ts`. The registry loads lazily; main-chunk code reads the generated
`levelIndex.gen.ts` instead. After adding or renaming a level run `npm run levels:index` (a test fails if it is stale).

## Modes, workshop and editor

- **Commissions** (Modes screen): a board of three orders from fictional customers. Each puzzle is generated from a seed and checked by replaying it through the real rules at exactly par. Some orders add a constraint: no more cuts than par, or zero waste.
- **Time attack:** solve as many generated puzzles as you can in 3 minutes. Skip costs 10 s.
- **Rush:** one-cut puzzles against a 60-second clock. Each solve adds 5 s; skip costs 5 s.
- **Relaxed timing** removes the clock in both timed modes (the clock counts up, and relaxed runs don't set records).
- **Workshop** (Shop, Library, Achievements and Rank tabs): wood chips buy cosmetics and rank gates them. Chips come from clears; campaign replays pay only a flat amount, and editor levels pay nothing.
- **Level editor** (Editor screen): draw a plank and a target with the pointer or the keyboard, see live shape checks, and playtest to verify a level. Verified levels appear in **My levels**. Sharing is planned, not released.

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
  styles/                  global, backdrop, settings, medal, replay, juice, workshop, modes, editor .css
  app/                     React UI
    App.tsx
    screens/               HomeScreen, LevelSelectScreen, GameScreen, SettingsScreen,
                           WorkshopScreen, ModesScreen, EditorScreen
    components/            GameCanvas, CompletionSheet, SettingsSheet, Backdrop, Icon, Common, Medal,
                           MetaBadge, LiveRegion
      workshop/            ShopTab, LibraryTab, AchievementsTab, RankTab
      modes/               timedRun (timed-run clock and state), TimedUi, commissionSession
      editor/              Board (keyboard and pointer drawing), Parts, MyLevels, sessions
  hooks/useStores.ts       React bindings to the game stores
  game/                    Framework-free game code
    engine/                GameEngine, GameState, rules (cutting), scoring, solutionRunner,
                           ReplayPlayer (isolated ghost replays), tools (saw, move, jigsaw, chisel, glue)
    geometry/              polygon, area, intersections, splitting, boolean, transforms, validation,
                           polyline and joinery (curved and joined cuts)
    input/                 PointerController (unified mouse/touch/pen input)
    levels/                levelTypes (chapters, difficulty), levelIndex (+ generated .gen: light, synchronous), levelRegistry (full data, lazy via loadLevels), logShapes (24-gon logs),
                           levels/{basics,geometry,efficiency,advanced,breather,craftsman,master,logs,workshop}.ts
    meta/                  rank (workshop XP and titles), rewards (chips and XP), achievements,
                           catalog and shop (cosmetics), library (species cards), state, meta
    modes/                 generator (seeded, verified puzzles), commissions, store (mode records)
    editor/                model, validate, solution (playtest verification), storage, store
    rendering/             GameRenderer, WoodRenderer, woodTextures, Effects (PixiJS)
    audio/                 AudioManager, music (generated tracks), musicWorker
    platform/haptics.ts    Haptics abstraction (Capacitor / Web Vibration)
    progression/           ProgressManager (unlocks, best scores)
public/
  sw.js                    Hand-written service worker
  manifest.webmanifest     PWA manifest
  icon.svg                 App icon
tests/                     Vitest unit tests: engine/, geometry/, levels/, meta/, modes/, editor/
e2e/                       Playwright end-to-end tests: game, mechanics, juice, meta, modes, editor
capacitor.config.ts        Capacitor configuration
```

## Install and run

```bash
npm install
npm run dev
```

`npm run dev` serves on this machine only (`http://localhost:5173`). To open it from a phone
or another computer on the same Wi-Fi/LAN, run `npm run dev:lan` instead: it also prints a
**Network** URL (for example `http://192.168.1.20:5173`).

## Build

```bash
npm run build     # type-checks (tsc -b) then builds to dist/
npm run preview       # serves dist/ on localhost:4173
npm run preview:lan   # builds, then serves dist/ on your LAN (prints the Network URL)
```

The Vite `base` is `./`, so the build works from any sub-path and inside Capacitor.

## Performance

- The game screen (PixiJS) is lazy-loaded, so PixiJS is kept out of the initial bundle.
- The renderer draws on demand instead of every frame: an idle board redraws about twice a second.
- Procedural wood textures are generated quickly (about 24 ms per material).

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
        + 150 if cuts < parCuts            (Under Par bonus and medal)
  ```

  rounded to the nearest integer. The maximum is 1000, or 1150 with the under-par bonus.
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
| Select a tool | Tool switch | `1`–`9` (`S` saw, `M` or `V` move) |
| Select next / previous piece | — | `]` / `[` (switches to Move) |
| Nudge a piece (Move) | Drag | Arrow keys (`Shift`: fine nudge) |
| Flip over (two-sided levels) | Flip button | `F` |
| Check | Check button | `Enter` (when no button has focus) |
| Deselect | Tap empty space | `Esc` |
| Undo | Undo button | `Ctrl/Cmd+Z` |
| Redo | Redo button | `Shift+Ctrl/Cmd+Z` (or `Ctrl/Cmd+Y`) |

## Running on mobile

### Browser on the same network

Run `npm run dev:lan` (live reload) or `npm run preview:lan` (production build) and open the
printed Network URL on your phone. Your computer's firewall must allow incoming connections
on port 5173 / 4173. Over plain `http://<ip>` the browser doesn't run the service worker (it
needs HTTPS or localhost), so offline play and "Add to Home Screen" install only work on a
deployed HTTPS build or in the Capacitor app.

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

## Changelog

Release notes are in [CHANGELOG.md](CHANGELOG.md). The current version is 0.5.0 (unreleased).

## Known limitations

- The saw cuts straight lines only. Curved cuts come from the Jigsaw tool, which unlocks in the Workshop track.
- Pieces can be rotated. They can be flipped over only on two-sided levels (`F`).
- Waste for a valid solution is set by the level, since used area always equals the target area.
  Scoring separates players by cut count, not by waste.
- Par is the designers' best known solution. For a few hard levels it isn't proven optimal, which
  is exactly what the Under Par medal rewards.
- The service worker (offline support) is registered only in production builds, and never inside
  the Capacitor native app.
