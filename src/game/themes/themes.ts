/**
 * Visual themes. CONTRACT (themes pass implements): a theme re-skins the UI via CSS custom
 * properties (`data-theme` on <html>) and the board via `boardTheme()`, read by the renderer.
 */
export interface BoardTheme {
  /** Workbench surface behind the board (when no bench mat overrides it). */
  surface: number;
  grid: number;
  /** Target silhouette fill / outline / hatching. */
  targetFill: number;
  targetLine: number;
  accent: number;
}

export const DEFAULT_BOARD: BoardTheme = { surface: 0x2a2b27, grid: 0xf3efe6, targetFill: 0x151614, targetLine: 0xf3efe6, accent: 0xd98245 };

let current = 'workshop';

/** Apply a theme to the document (idempotent). */
export function applyTheme(id: string): void {
  current = id;
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = id;
}

export function currentTheme(): string {
  return current;
}

export function boardTheme(): BoardTheme {
  return DEFAULT_BOARD;
}
