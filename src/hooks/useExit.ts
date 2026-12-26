import { useCallback, useEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion';

/** How long a closing sheet stays mounted; motion.css `--dur-exit` (150 ms) must finish inside it. */
export const EXIT_MS = 180;

/**
 * Exit animation for a scrim + sheet. Attach `ref` to the `.scrim` element and call `close()` instead of
 * `onDone` directly: it marks the scrim `data-closing` (CSS plays the exit, clicks pass through) and calls
 * `onDone` after EXIT_MS, or at once under reduced motion. Focus return stays with useDialog's unmount cleanup.
 */
export function useExit(onDone: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const close = useCallback(() => {
    const el = ref.current;
    if (!el || el.hasAttribute('data-closing')) return;
    if (prefersReducedMotion()) return done.current();
    el.setAttribute('data-closing', '');
    timer.current = window.setTimeout(() => done.current(), EXIT_MS);
  }, []);
  return { ref, close };
}
