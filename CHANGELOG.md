# Changelog

All notable changes to CUTWISE. Format loosely follows [Keep a Changelog](https://keepachangelog.com/).

## Planned / Future (not scheduled yet)

- **Native haptics on mobile builds.** The abstraction is already in place (`src/game/platform/haptics.ts`): it auto-detects Capacitor's Haptics plugin at runtime and otherwise falls back to the Web Vibration API. To enable later: `npm i @capacitor/haptics && npx cap sync`. No code changes needed beyond that; consider tuning the impact styles per event (cut = medium, snap/fit = light, solve = success notification) once tested on real devices.
- **Native file sharing:** add `@capacitor/share` + `@capacitor/filesystem` so the result card shares as an image inside the iOS/Android apps (the web share sheet handles it in browsers; native WebViews fall back to a download).
- **Sharing custom levels** (the client-side level editor ships in 0.5): share a level as a link/code and play friends' levels. Encoding can be serverless (level data in the URL); browsing/rating community levels would need a backend (Hono) later.
- **Friend ghosts:** share a replay code ("beat my Gatehouse in 4 cuts") and race the friend's ghost; serverless — the replay data travels in the link.
- **Blueprint scanner:** photograph a simple shape (cookie cutter, logo) and turn it into a level (on-device edge tracing → polygon → solvability check).
- **Speedrun clips:** auto-record the last solve as a short GIF/video with a CUTWISE watermark for social sharing.
- **Pass-and-play duel:** two players alternate cuts on one board on the same phone; whoever makes the last correct cut wins. Offline.
- **Future chapter mechanics:** Magnets (pieces attract/repel when moved close), Gravity Bench (a tilted board: cut pieces slide until they hit something, so cut order matters), Painted Wood (each piece must come from the right painted region; patterns as well as colour), Dull Blade (the blade dulls with cut length; plan short cuts or spend a turn sharpening), Inlay (cut a shape from one board and set it into a matching hole in another).
- **iOS home-screen icon:** add a 180×180 PNG `apple-touch-icon` (iOS ignores the SVG).

## [Unreleased] — 1.1.0 (juice, Speed Cut, undo limit, living Home)

### Added
- **Board juice:** slow-motion solving moment (with a winding-down whoosh), combo heat (the guide warms with perfect cuts; sparks at 5+; colour-safe pips), a sawdust pile that builds along the board and is swept away on a 3-star solve.
- **Close calls:** a stamped "ooh" moment for a boss plank at par or a timed solve with ≤ 3 s left.
- **Wood haptics:** each species has its own cut/place vibration pattern (Web Vibration, or the Capacitor plugin if present).
- **Battery saver** (Settings → Performance: Auto / On / Off): Auto turns on at ≤ 20% battery (not charging) or with Data Saver; trims effects, skips the flourish, pauses music (with a one-time note on Home).
- **Reduce motion** setting (Match system / Reduce) for every animation, including the Home plank.
- **Seasonal My Workshop:** the window shows winter snow, spring rain, summer sun or autumn leaves, plus a December garland, October pumpkins and a warmer evening lamp.
- **Speed Cut** mode: 60 s of generated planks; the target shows for a second, then fades (no fade with relaxed timing); personal best.
- **Undo limit:** 2 undos per attempt; more via a rewarded ad, 15 chips (no ads) or Restart. Zen, the editor and coached tutorial levels stay unlimited.
- **Living Home plank:** a calm saw–split–heal loop you can saw yourself by dragging across it.
- **Dev-only `?unlockall`** for testing (stripped from production builds).
- **Load safety net:** a failed screen download shows "Couldn't load this screen" with Retry instead of a blank app.

### Changed
- **Music starts the instant you first tap:** the loop is built in a background worker right after the page appears (browsers allow sound only after a gesture), and the fade-in is ~0.5 s instead of ~2.5 s.
- The board stops rendering entirely while idle (was ~240 frames/s on an idle level).
- Settings and the interactive Home plank load on demand: main bundle 96.2 kB gzip (was 97.5 kB in 1.0).

### Fixed (two independent reviews, each finding verified first)
- Speed Cut: Skip during the slide no longer throws away a plank; 2-undo limit; the reveal starts after the board is drawn; relaxed runs can finish; one announcement per plank.
- "Close call · 0% waste" fired on most levels (a correct solve always wastes exactly the spare wood) — removed.
- Undo sheet: never blanks the app if its code fails to load; chips always offered; no extra undo granted after Restart; safe initial focus; accessible name matches the visible "Undo · 2".

## 1.0.0 (130 levels, six new mechanics, boosters)

### Added
- **Seven new chapters (61–130):** Custom Orders (story jobs from four recurring customers, work-order slips before/after), The Lathe (round stock, fixed saw, Turn/Cut), Mirror Shop (every cut happens twice), Night Shift (plan from memory under one lamp), Conveyor Line (cut moving boards; one stroke across belt boards = one cut), Warped Wood (boards spring when released; no hand-turning), Dovetail Dojo (dovetail sockets and tails; grand finale "The Joiner's Gate").
- **Boosters (opt-in "watch to get", chips when no ad provider):** in-level Boost (a random booster useful right now — Laser Guide, X-Ray, Par Shield, Golden Saw — applied at once, once per attempt), Second Chance (+15 s in timed modes), Lucky Crate after campaign solves (odds shown), Streak Keeper.
- **Bonus screen:** Wheel and Happy Hour (3 charges → reward, then a 1-hour cooldown, unlimited cycles), booster stash. Each ad request carries its placement; optional per-placement ad units for reporting.
- **Master Craftsman stamps:** a hidden 4th goal per level (only goals the level's own solution can meet), revealed after the first clear. **Titles** to equip, shown on Home and the share card.
- **My Workshop:** a static SVG workshop that fills with furniture as chapters, achievements and ranks are earned.
- **Zen mode** (endless, calm, adaptive) and **Weekly Boss Plank** (same plank for everyone each ISO week, local Hall of Fame).
- **Perfect-solve flourish**, Laser Guide and X-Ray overlays (colour-safe and reduced-motion variants).
- **Sound of the wood** (each species saws and lands differently) and an **On beat** rhythm bonus (+1 chip per on-beat cut, up to 3).

### Changed
- **Level data loads lazily:** a small generated index (`npm run levels:index`) stays in the main chunk; geometry/solutions load right after first paint. Main bundle 97.5 kB gzip (was 107 kB at 60 levels).
- Golden Saw / Happy Hour multiply a level's own chips, not chapter bonuses or stamp rewards (×3 cap).

### Fixed (from two independent reviews, each finding verified before fixing)
- Conveyor: tapping a belt board no longer takes it off the belt unrecorded (replays matched live play again); cut piece ids no longer depend on stack order.
- Warped Wood: equal halves spring the same way whichever direction you saw.
- Lathe: cuts through rim vertices stay exact after 45°/60°/120° turns; "Saw along hint" works on the lathe.
- Par Shield and Laser are only offered where they work; Streak Keeper can't charge twice after a replay; the belt pauses under every sheet; Restart resets belt controls; the stamp timer starts after the work order.
- Level tiles no longer overflow with stamp + medal; Laser pulse stops after ~2 s; announcements work inside dialogs; live regions fill after mount; brass icons meet 3:1 in light themes; mechanic controls wrap at 320 px.
- Tapping a level before level data arrives shows "Loading levels…" and retries on failure.

## 0.9.0 (tools in the campaign, 60 levels)

### Added
- **Chapter 5 · The Tool Wall (41–50):** one coached level each for the jigsaw, chisel and glue, then levels that combine them; boss "The Gatehouse".
- **Chapter 6 · Timber Yard (51–60):** grain, knots, two-sided boards and extra boards, mixed with the tools; new campaign finale "The Timber Yard".
- **Tool coaching:** first time a tool appears, a coach mark points at it and then explains the gesture; untried tools show a "New" badge.
- **Level select tracks:** Campaign / Round Logs / Workshop Rules tabs (locked tabs say why); Home flags newly unlocked side tracks; rank-up offers "Try it in Workshop Rules".
- Five tools fit the tool switch from 360 px (icon above label).

### Changed
- **Harder bosses:** chapter 1's boss is now "Chimney Cottage" (difficulty 5) and chapter 3's "Gusseted Bookends" (8); same ids, so saves keep working.
- **Chisel levels validate strictly:** a skipped notch can no longer pass as "close enough" (coverage tolerance stays below half a notch).
- The desktop cutting-plans background draws every board of multi-board levels.

## 0.8.0 (chapters, sharing, colour-safe)

### Fixed
- **Music freeze on phones:** the music loop used to finish rendering on the main thread (and fell back to synthesising there if the worker took over 4 s), freezing the game for a moment when music started. Now everything — synthesis, reverb (FFT convolution, matching the old ConvolverNode output to −54 dB), mix and loudness — runs in the Web Worker; the page only wraps the result in AudioBuffers. A very slow device skips music instead of freezing.
- **Theme flash on start:** the saved theme is applied before first paint (tiny `public/theme-boot.js`, since the CSP forbids inline scripts) and re-applied in a layout effect.

### Added
- **Chapters:** the 40 levels form 4 chapters (Apprentice Bench, Joiner's Row, Craftsman's Loft, Master's Hall); levels 10/20/30/40 are boss planks (full-width tile, "Boss plank" eyebrow). Level ids and saves unchanged.
- **Milestones on the completion sheet:** chapter complete (one-time bonus chips), rank up (with what it unlocked), every 7 three-star clears in a row.
- **Share your result:** a themed 1080×1350 image of the solved board, stars and stats through the native share sheet (download fallback). Loaded only when tapped.
- **Colour-safe board** (Settings → Accessibility, off by default): hatching, ✓ badges, corner marks and Okabe-Ito colours so no board state relies on hue.
- Completion sheet: "Next level" stays pinned at the bottom.

### Changed
- E2E design screenshots are opt-in: `SHOTS=/tmp/cutwise-shots npx playwright test`.
- The old "Tea Break" chapter (and its achievement) is gone with the new chapter layout.

## 0.7.0 (polish)

### Fixed
- **No sound on iPhone:** iOS put Web Audio on the "ambient" session, which the silent switch mutes. The game now asks for the media session (`navigator.audioSession`, or a looping silent `<audio>` on older iOS). Side effect: like any media, it pauses other apps' music while CUTWISE plays sound.

### Added
- **Unlock reveal:** buying (or ad-unlocking) an item opens a short celebration with the item, a wood-shaving burst, the chips counting down, and achievements earned. Accessible dialog; reduced motion shows no movement.
- **Visible "can't buy" feedback:** a refused Buy shakes and shows "Need N more chips" / "Unlocks at rank N" on the card (also in the hint sheet), plus a warning haptic.
- **Motion system:** shared easing/duration tokens (`motion.css`); direction-aware screen transitions (View Transitions API, skipped when unsupported or under reduced motion); exit animations for the pause menu, hint sheet and editor confirm; Workshop tab fade.
- **Focus on route change:** focus moves to the new screen's heading (WCAG 2.4.3).
- `npm run dev:lan` / `npm run preview:lan` for testing on devices on the same network; `dev`/`preview` are now localhost-only.

### Changed
- **Ads on standby:** with no provider configured (the default) no ad UI appears anywhere — no ad buttons or ad text in the shop, chips-only hints, no Ads section in Settings. The ads layer is unchanged and comes back once a provider is configured.

## 0.6.0 (themes & optional ads)

### Added
- **Themes** (shop slot "Themes"; UI via CSS tokens on `data-theme`, board colours via `boardTheme()`, theme-aware desktop backdrop): Workshop (default), Kyoto (washi paper, sumi ink, indigo, vermilion seal, shoji grid), Inkpop (original comic-book style: ink outlines, halftone, yellow/teal/magenta on night navy), Nordic (light birch, sage), Arcade (retro synth night, perspective-grid horizon), Forest (cabin at dusk, lantern amber). Every theme is unit-tested for WCAG AA contrast; light themes keep a dark board so the wood pops.
- **Ad-based unlocks** for shop items: owned forever after N rewarded ads (Kyoto: 3), or 24-hour rentals (Inkpop, Arcade) that auto-revert when they expire; themes with an ad option can also be bought with chips.
- **Daily hints:** 2 free hint unlocks per local day (one unlock covers every hint step of the level); more via a rewarded ad, or 25 wood chips when ads aren't available.
- **Ads layer** (`src/game/ads/`): provider interface with `none` (production default — no ads, no reserved space, no third-party requests), a DEV-only test provider (`?testads`), and scaffolding for AdMob (Capacitor) and Google H5 Games Ads / AdSense (web) that stays off until IDs are configured and the player consents. Mobile bottom banner below the toolbar; desktop banner in the right gutter (cutting plans stay on the left). Settings → Ads: explanation, personalised-ads consent (off by default), "Remove ads — coming soon".
- **ADS.md**: owner's guide — how ad revenue works, costs, backend needs, platform options, compliance checklist (consent/UMP, iOS ATT, store declarations, ads.txt/app-ads.txt), CSP changes per provider, integration steps.

### Notes
- No real ad network has been tested yet (no accounts); consent (UMP/CMP) and iOS ATT flows must be added before enabling real ads.
- Daily limits use the device clock (no backend), so changing the date can grant extra free hints.

## [0.5.0]

### Juice
- **Perfect cuts and combos:** a cut that lies on a line of the level's intended solution is perfect. Consecutive perfect cuts build a combo (rising pitch, a "Perfect ×N" label, haptics that strengthen up to 5).
- **Solve finish:** slow-motion moment, score and wood chips count up, stars land one by one, an under-par stamp, a rewards row, achievement toasts and a rank-up banner.
- **Streak chip** for consecutive 3-star solves; **haptic patterns** per moment (cut, perfect, solve, rank-up, achievement, fail).
- Reduced motion: count-ups show final values at once, achievements appear without staggering, and particle and blade effects are reduced.

### Progression
- **Wood chips** are the currency. Each new clear pays `round(score / 50)`, plus +5 first clear, +3 for 3 stars, +4 under par, +3 zero waste and +1 per perfect cut (max +5). A 3-star streak adds its length (capped at 10) from the second run on.
- **Anti-farming:** a campaign replay pays a flat 3 chips and 5 XP and leaves the streak alone. Editor levels pay nothing. Commissions, Time attack and Rush pay full rewards.
- **Workshop rank 1–20** from XP (`round(score / 25)`, plus first clear +15, 3 stars +10, under par +10). Titles run from Sweeper to Grand master; rank 2 needs 50 XP, rank 5 460, rank 10 1,680, rank 15 3,410 and rank 20 5,560.
- **23 achievements:** clears, under-par and zero-waste counts, perfect cuts, combos, a fast 3-star, chapter completions, Round Logs, streaks, ranks, collections, commissions and chip totals.
- **Shop** (Workshop screen): 6 wood species (Cherry, Maple, Ash, Padauk, Zebrawood, Ebony), 4 extra saw blade finishes, 4 extra bench mats and 4 extra sawdust colours, each gated by rank 1–8.
- **Wood library:** a card per species (9 in all). Level woods are "met" once a level using them is cleared; shop woods show owned, equipped or locked.

### Modes
- **Commissions:** a board of 3 orders from fictional customers. Every puzzle is generated from a seed and verified by replaying it through the real rules at exactly par. Some orders add a constraint (no more cuts than par, or zero waste). Difficulty rises from 1.5 to 7 as orders are completed.
- **Time attack:** 3 minutes, solve as many puzzles as you can; skip costs 10 s.
- **Rush:** 60 seconds of one-cut puzzles; each solve adds 5 s and skip costs 5 s.
- **Relaxed timing** (Modes screen): no time limit, the clock counts up, and relaxed runs don't set records.

### Workshop mechanics
- **Tools:** Jigsaw (rank 3) for curved cuts, Chisel (rank 5) for notches, Glue (rank 7) for joins.
- **Materials and rules:** grain direction, knots, two-sided pieces you can flip (F), and levels with several planks.
- **Workshop Rules track:** 13 levels (W1–W13: Wave, Floorboards, Coat Hook, Knotty Pine, Two Offcuts, Mirror Image, Puzzle Piece, Burl, Gable End, Tenon, Battlements, Long Board, Glue-up), unlocked at workshop rank 3 and played in order.

### Audio
- **Layered music:** the track gains layers as the outline fills.
- **Ducking:** the music steps down while the saw runs and on big moments.
- **New sound effects** for perfect cuts, stars, chips, streaks, achievements, rank-ups, the last-10-seconds countdown, time-up, and the Jigsaw, Chisel and Glue tools.

### Level editor
- **Client-side editor** (Editor screen): draw the plank and target with the pointer or the keyboard, with live shape checks.
- **Playtest to verify:** solve the drawn level once. The solution and par are recorded from your play, and the level then appears in **My levels** (up to 50).
- **Sharing:** coming soon (see Planned).

### Levels
- 63 authored levels: 40 campaign, 10 Round Logs and 13 Workshop Rules. Time attack, Rush and Commissions generate endless puzzles.

### Quality pass
- Lean code: shared `prng`/`sanitize`/`format` utils replace duplicated helpers; unused exports removed; meta rewards and wood textures load lazily (initial JS 102.9 → 98.8 kB gzip, feature screens 4–9 kB lazy chunks); streak uses a narrow store subscription; timed runs dispose explicitly; the `window.__cutwise` debug hook exists only in dev builds.
- WCAG 2.2 AA fixes for the new screens: zoom-safe "Time's up" sheet, named streak chip, focus kept after deleting/duplicating custom levels, no flicker under reduced motion, tap-to-move corners in the editor (2.5.7), label-in-name on shop buttons, readable "Share — coming soon", non-colour low-time cue ("Hurry"), proper headings/tab panels, linked reasons for disabled editor actions, screen-reader-stable completion numbers, icon-only tool switch on very narrow screens. Known limitation: jigsaw/chisel/glue have no keyboard path yet.

## [0.4.0] — polish: security, compatibility, accessibility

### Security
- Strict Content-Security-Policy (no `unsafe-eval`, no inline scripts; PixiJS switched to its CSP-safe `pixi.js/unsafe-eval` shim) — verified with zero violations on the production build incl. music worker.
- `public/_headers` for static hosts: CSP + `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy, COOP/CORP.
- Saved progress is treated as untrusted: schema-validated, clamped, prototype-pollution-safe, size-guarded; never throws.
- Service worker caches only same-origin 200 responses, skips Range requests, HTML-only navigation fallback; cache v2.
- `npm audit --omit=dev`: 0 vulnerabilities. See `SECURITY.md`.

### Compatibility
- Explicit build targets (iOS/Safari 15.4+, Chrome/Android WebView 100+, Firefox 100+). See `COMPATIBILITY.md`.
- Safari/iOS audio: `webkitOfflineAudioContext`, AudioBuffer/`startRendering` fallbacks, unlock on `touchend`/`click`, resume after iOS `interrupted` state; silent switch respected.
- Music worker falls back to the main thread if it can't start or doesn't answer in 4 s.
- Board renderer failure (no WebGL) shows a calm fallback with "Try again" instead of crashing; renderer resolution capped at 2× on low-memory devices.
- iOS dynamic-viewport fix for sheets (`dvh`).
- Music rendered at 22.05 kHz (content is lowpassed < 5.5 kHz): loop memory ~19 MB → ~9 MB, synthesis twice as fast.

### Accessibility (WCAG 2.2 AA)
- Contrast fixes (`--text-3` 3.5 → 5.7:1, `--text-2` nudged, accent-on-tint badge 5.0:1, visible switch/slider edges); `prefers-contrast: more` and forced-colors support.
- Visible focus rings everywhere; dialogs trap focus, restore it, close on Escape where sensible, background `inert`.
- Polite live region announcing cuts, placements, rejections, solves and replays.
- Keyboard play: `[`/`]` select pieces, arrows nudge (Shift = fine), Q/E rotate, Enter = Check. Optional "Assisted cutting" (Settings → Accessibility) saws along revealed hint lines.
- Pinch-zoom no longer disabled. See `ACCESSIBILITY.md`.

## [0.3.0]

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
