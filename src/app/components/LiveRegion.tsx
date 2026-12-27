import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { loadJson, saveJson } from '../../game/util/sanitize';

/** Visually hidden polite live region. Re-announces identical text by alternating a trailing NBSP. */
export function LiveRegion({ message }: { message: { id: number; text: string } | null }) {
  return (
    // data-keep-active: useDialog leaves it un-inert, so announcements made from inside a sheet are still spoken.
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="live-region" data-keep-active>
      {message ? message.text + (message.id % 2 ? '' : '\u00a0') : ''}
    </div>
  );
}

/**
 * A polite status region that exists empty and is filled just after mount: screen readers ignore a
 * `role="status"` that arrives with its content already inside. Use it for text that appears with a card.
 */
export function Say({ text }: { text: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setSaid(text), 80);
    return () => window.clearTimeout(t);
  }, [text]);
  return (
    <p className="sr-only" role="status">
      {said}
    </p>
  );
}

/**
 * Debounced announcer. Messages with the same `key` replace each other within the window
 * (so a burst of nudges or placements is read once); different keys are joined in order.
 */
export function useAnnouncer(delay = 350) {
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const queue = useRef(new Map<string, string>());
  const timer = useRef(0);
  const idRef = useRef(0);

  const flush = useCallback(() => {
    timer.current = 0;
    const text = [...queue.current.values()].join('. ');
    queue.current.clear();
    if (text) setMessage({ id: ++idRef.current, text });
  }, []);

  const announce = useCallback(
    (text: string, key = text) => {
      queue.current.delete(key); // keep latest-wins ordering
      queue.current.set(key, text);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, delay);
    },
    [delay, flush],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { message, announce };
}

// ------------------------------------------------------------------ accessibility preferences
// Stored in localStorage under their own key (independent of game progress data).

const ASSIST_KEY = 'cutwise.a11y.assistedCutting';
const listeners = new Set<() => void>();

const readAssist = (): boolean => loadJson(ASSIST_KEY, 8) === 1;

export function setAssistedCutting(on: boolean) {
  saveJson(ASSIST_KEY, on ? 1 : 0); // stored as "1"/"0" (unchanged format); no-op if storage is unavailable
  for (const l of listeners) l();
}

/** "Assisted cutting": adds a button that saws along the revealed hint line (no pointer needed). */
export function useAssistedCutting(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      window.addEventListener('storage', fn);
      return () => {
        listeners.delete(fn);
        window.removeEventListener('storage', fn);
      };
    },
    readAssist,
    () => false,
  );
}
