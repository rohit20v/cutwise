/**
 * Visual themes. A theme re-skins the UI through CSS custom properties (`data-theme` on <html>,
 * see styles/themes.css) and the board through `boardTheme()`, read by the renderer on attach.
 * Runtime cost: one attribute write per change and one lookup per level start.
 *
 * Bench-mat precedence: a bench mat the player equipped (anything but the default Charcoal)
 * overrides `surface` and `grid`; the theme then only supplies the target and accent colours.
 */
export interface BoardTheme {
  /** Workbench surface behind the board (when no bench mat overrides it). */
  surface: number;
  grid: number;
  /** Multiplier on the faint grid/dot alpha (themes with a dark grid on a light mat need more). */
  gridAlpha: number;
  /** Target silhouette fill / outline / hatching. */
  targetFill: number;
  targetLine: number;
  /** Handles, hint lines, guide. */
  accent: number;
  /** Selected-piece outline (a lighter accent). */
  select: number;
}

export const DEFAULT_BOARD: BoardTheme = { surface: 0x2a2b27, grid: 0xf3efe6, gridAlpha: 1, targetFill: 0x151614, targetLine: 0xf3efe6, accent: 0xd98245, select: 0xf0a46a };

/**
 * Light themes keep a dark board (ink stone, slate) inside the pale UI so wood and target stay high-contrast.
 * `surface` is pre-mixed in the dark range, so wood (L* ≥ 55) always separates from it.
 */
const BOARDS: Record<string, BoardTheme> = {
  workshop: DEFAULT_BOARD,
  kyoto: { surface: 0x252c3b, grid: 0xf2ede1, gridAlpha: 1.6, targetFill: 0x121722, targetLine: 0xf2ede1, accent: 0xe0553a, select: 0xf08a6e },
  inkpop: { surface: 0x18235a, grid: 0x9fb0ff, gridAlpha: 1.6, targetFill: 0x070a1c, targetLine: 0xffd23f, accent: 0xffd23f, select: 0xfff0a8 },
  nordic: { surface: 0x3a4240, grid: 0xf4f1ea, gridAlpha: 1.3, targetFill: 0x1d2322, targetLine: 0xf4f1ea, accent: 0x8fbf9f, select: 0xb9e0c6 },
  arcade: { surface: 0x2a1a4d, grid: 0x2de2c9, gridAlpha: 1.8, targetFill: 0x0c0719, targetLine: 0x2de2c9, accent: 0xff3d9a, select: 0xff8cc0 },
  forest: { surface: 0x1f3022, grid: 0xd8e6c8, gridAlpha: 1.2, targetFill: 0x0f1710, targetLine: 0xe8e2c8, accent: 0xe8a33d, select: 0xffd08a },
};

let current = 'workshop';

/** Apply a theme to the document (idempotent). */
export function applyTheme(id: string): void {
  current = id in BOARDS ? id : 'workshop';
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = current;
  try {
    localStorage.setItem('cutwise.theme', current); // read by public/theme-boot.js before the next first paint
  } catch {
    /* storage unavailable */
  }
  // Browser chrome follows the page background.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

export function currentTheme(): string {
  return current;
}

/** Board colours of the active theme (or of `id`, for previews). */
export function boardTheme(id: string = current): BoardTheme {
  return BOARDS[id] ?? DEFAULT_BOARD;
}
