import { useEffect, useSyncExternalStore } from 'react';

/** Banners hide while any sheet/dialog/replay holds a suppression (never ads over dialogs). */
let count = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function useSuppressAds(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    count++;
    notify();
    return () => {
      count--;
      notify();
    };
  }, [on]);
}

export const useAdsSuppressed = (): boolean =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => count > 0,
  );
