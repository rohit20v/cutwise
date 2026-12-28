import { useSyncExternalStore } from 'react';
import { progress } from '../game/progression/ProgressManager';

const OS_QUERY = '(prefers-reduced-motion: reduce)';

/** Reduced motion: the system setting OR the in-app Settings → Motion → "Reduce". */
export const prefersReducedMotion = (): boolean => !!globalThis.matchMedia?.(OS_QUERY).matches || progress.settings.motion === 'reduce';

/** Calls `fn` when either source changes; returns the unsubscribe. */
export function subscribeReducedMotion(fn: () => void): () => void {
  const mq = globalThis.matchMedia?.(OS_QUERY);
  mq?.addEventListener('change', fn);
  const off = progress.subscribe(fn);
  return () => {
    mq?.removeEventListener('change', fn);
    off();
  };
}

export const useReducedMotion = (): boolean => useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
