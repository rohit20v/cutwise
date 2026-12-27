import { useEffect, useState, useSyncExternalStore } from 'react';
import { progress } from '../../../game/progression/ProgressManager';

/** Epoch ms when Happy Hour ends, or 0 when it is not running. Re-renders at the moment it ends. */
export function useHappyUntil(): number {
  const until = useSyncExternalStore(progress.subscribe, () => progress.meta.happy.until);
  const [, tick] = useState(0);
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) return;
    const t = window.setTimeout(() => tick((n) => n + 1), left + 50);
    return () => clearTimeout(t);
  }, [until]);
  return until > Date.now() ? until : 0;
}

/**
 * "Now" for countdowns: refreshed once a minute, when the tab returns, and exactly at each of `deadlines`
 * (so "Ready" appears on time). Only mounted on the Bonus screen.
 */
export function useNow(deadlines: readonly number[]): number {
  const [now, setNow] = useState(Date.now);
  const key = deadlines.join(',');
  useEffect(() => {
    const update = () => setNow(Date.now());
    update(); // a deadline just changed (a charge was made): count from the real time
    const timers = deadlines.filter((d) => d > Date.now()).map((d) => window.setTimeout(update, d - Date.now() + 50));
    const every = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(every);
      document.removeEventListener('visibilitychange', update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return now;
}
