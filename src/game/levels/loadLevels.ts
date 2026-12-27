/**
 * The full level data (geometry, solutions, stories) is a separate chunk: it is neither downloaded
 * nor evaluated at startup. `preloadLevels` fetches it once the app is idle; screens that need
 * geometry use `loadedLevels()` when it is ready and `loadLevels()` otherwise.
 */
export type LevelData = typeof import('./levelRegistry');

let loaded: LevelData | null = null;
let pending: Promise<LevelData> | null = null;

export function loadLevels(): Promise<LevelData> {
  pending ??= import('./levelRegistry').then(
    (m) => (loaded = m),
    (e: unknown) => {
      pending = null; // allow a retry after a failed fetch
      throw e;
    },
  );
  return pending;
}

/** The level data if it has finished loading, else null. */
export const loadedLevels = (): LevelData | null => loaded;

/** Start loading when the browser is idle (after first paint); failures surface on the next real `loadLevels`. */
export function preloadLevels(): void {
  const go = () => void loadLevels().catch(() => {});
  if ('requestIdleCallback' in globalThis) globalThis.requestIdleCallback(go, { timeout: 2000 });
  else setTimeout(go, 200);
}
