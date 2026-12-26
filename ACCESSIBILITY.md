# Accessibility

Target: **WCAG 2.2 level AA**. This is a self-assessed status, not a formal audit; no screen-reader pass on real devices has been done yet (checked with Playwright + DOM/ARIA assertions only).

## What is supported

- **Contrast** – every text token is ≥ 4.5:1 on `--bg` and `--bg-2`; control boundaries (switch track, slider track) use `--ui-edge` at ≥ 3:1. A Playwright test guards the tokens. `prefers-contrast: more` strengthens borders and secondary text; `forced-colors` keeps the switch legible.
- **Focus** – all buttons, switches, radios, sliders, level tiles, the music toggle and the board show a 2 px accent ring (≥ 3:1 on every surface). Tiles draw it inside, since their scroller clips.
- **Dialogs** (pause sheet, completion sheet, reset confirmation) – `useDialog`: focus moves in on open, Tab is trapped (modal ones), the rest of the app is `inert`, focus returns to the opener on close, `aria-modal` + `aria-labelledby`. Escape closes the pause sheet and cancels the reset confirmation; it is ignored on the completion sheet (the level is solved, there is nothing to go back to). The music toggle stays usable by pointer while a sheet is open.
- **Live announcements** – one polite, debounced live region on the game screen: level intro/objective, cuts (“Cut 1 of par 1, 2 pieces”), rejected cuts and Check feedback (the toast is `aria-hidden` so nothing is read twice), piece placed/snapped/fitted, rotation, piece selection, level solved with score and stars, replay start/finish.
- **Board** – a labelled group with `aria-describedby` instructions (hidden text) and keyboard play, below.
- **Semantics** – one `h1` per screen, ordered headings, `aria-pressed` on the tool switch, `role="switch"`/`aria-checked` for toggles, a proper radiogroup (roving tabindex, arrow keys) for music tracks, text alternatives for stars, the difficulty meter and the difficulty curve, decorative SVG icons `aria-hidden`.
- **Targets** – interactive controls are ≥ 44 px (switch hit area extended with padding); nothing is below the WCAG 2.5.8 minimum of 24 px.
- **Motion** – `prefers-reduced-motion` shortens all transitions and stops the replay pulse; the renderer and replay also read it.

## Keyboard map (game screen)

| Key | Action |
| --- | --- |
| `S` / `M` (or `V`) | Saw tool / Move tool |
| `1`–`9` | Select the tool at that position in the tool switch (Jigsaw, Chisel and Glue appear on Workshop levels that use them) |
| `]` / `[` | Select next / previous piece (reading order; switches to Move) |
| `F` | Flip the selected piece over (two-sided levels only) |
| Arrow keys | Nudge selected piece 0.5 unit (snaps to nearby corners/edges) |
| `Shift` + arrows | Fine nudge, 0.1 unit (almost no snapping) |
| `Q` / `E` | Rotate selected piece 90° left / right (`Shift`: 15°) |
| `Enter` | Check (only when no button has focus) |
| `Esc` | Deselect; skip a running replay; close the pause sheet |
| `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` | Undo, redo |
| `Tab` | Normal focus order (never captured by the board) |

**Assisted cutting** (Settings → Accessibility, stored in `localStorage` key `cutwise.a11y.assistedCutting`): in Saw mode, once Hint has revealed a pencil line (Hint → Show cut), a “Saw along hint line” button saws along the latest revealed line. With keyboard moving this makes the early levels completable without a pointer.

## New screens (0.5)

### Editor board (keyboard)

The editor board (`src/app/components/editor/Board.tsx`) is a focusable SVG on a 0.5-unit grid. Keyboard cursor and announcements (polite live region):

| Key | Action |
| --- | --- |
| Arrow keys | Move the cursor 0.5 unit (`Shift`: 2 units). If a corner is picked up, it moves with the cursor. Each move announces the coordinates, and the corner it is on |
| `Enter` / `Space` | Place a corner at the cursor; on the first corner, close the shape. On a corner, pick it up; press again to drop it. In rectangle mode, the first press sets one corner and the second sets the opposite one |
| `Delete` / `Backspace` | Remove the corner at the cursor (or the one picked up) |
| `[` / `]` | Jump to the previous / next corner, announcing its number and coordinates |
| `Escape` | Cancel a corner move (restores its position) or a pending rectangle corner |

Pointer drawing: drag a corner to move it, or tap it (no movement) to keep it picked up and tap again where it should go (single-pointer alternative to dragging, 2.5.7). Playtest is blocked until the shape is valid, and the reason is announced.

### Workshop tabs

Shop, Library, Achievements and Rank form a `tablist` with `aria-selected`, roving `tabindex` and a `tabpanel` per tab. Left and right arrows move between tabs (wrapping), `Home` and `End` jump to the first and last. Purchases and equips are announced through the live region.

### Timed modes: Relaxed timing (WCAG 2.2.1)

- **Relaxed timing** (Modes screen, switch, off by default) removes the time limit from Time attack and Rush. The clock counts up as time played instead of down. Skipping a puzzle costs no time. Relaxed runs don't save records, so the switch is a real opt-out of the time limit.
- The setting is saved with the rest of the modes data and applies to the next run.

### Timed modes: announcements

- The clock is a `role="timer"` with `aria-live="off"`, so it doesn't speak every second.
- Milestones are announced once through a `role="status"` region at 2:00, 1:00, 0:30 and 0:10 left (for example "1:00 left"), then "Time's up. You solved N." at the end.
- The countdown tick in the final 10 seconds is an extra. The clock changes style as it gets low, and the milestone text carries the same information, so sound is never the only signal.

### Reduced motion (`prefers-reduced-motion: reduce`)

- **Solve finish:** score and chip count-ups show their final values at once, and achievement toasts appear without staggering.
- **Board effects** (perfect cuts, kerf, sawdust): sparks and dust are about a third as many, the blade spins more slowly, and the kerf fades in one piece instead of sweeping along the cut.
- **Replays** receive the same flag from the user's setting.
- **CSS:** juice, modes, editor and workshop styles shorten or drop transitions and animations under the media query.
- Perfect-cut and combo labels are still announced in text.

## Known limitations

- Free-form sawing and dragging are inherently spatial and pointer-driven. Without a pointer you can only cut along the solution lines the hint system reveals, so levels are not completable by keyboard where the intended solution needs several moves of pieces whose lines were already invalidated, or where you want a cut other than the designer's. (“Latest revealed line” is used; earlier lines are not re-cut.)
- Jigsaw, Chisel and Glue have no keyboard path yet; only the (assisted) saw can be driven without a pointer, so Workshop levels that need those tools are pointer-only.
- The canvas itself exposes no per-piece DOM; the board is described through the instructions and live announcements, not a navigable tree. Piece descriptions give number, size and fit state, not exact coordinates.
- The difficulty meter's unfilled segments are low contrast; the same information is available as text (“Difficulty 4 of 10, medium”).
- Locked level tiles are dimmed (disabled controls are exempt from contrast requirements).
- Replay is a timed animation; it can be skipped at any time (Esc or the overlay button) but not paused.
- Audio has no captions; sound is never the only carrier of information (all feedback also appears as text/visuals).

## Files

`src/hooks/useDialog.ts`, `src/app/components/LiveRegion.tsx` (live region, announcer, assisted-cutting preference), keyboard helpers in `GameEngine` (`cycleSelection`, `nudgePiece`, `describePiece`), tests in `e2e/game.spec.ts` (`a11y:` prefix).
