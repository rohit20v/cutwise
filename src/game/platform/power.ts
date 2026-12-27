/**
 * Battery saver (contract; detection and the Settings control are implemented by the power pass).
 * `lowPower()` is true when effects, the flourish and music should be reduced.
 */
type Listener = () => void;
const listeners = new Set<Listener>();
let low = false;

export const lowPower = (): boolean => low;

export function subscribePower(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** For the power pass: set the effective state and notify subscribers. */
export function setLowPower(on: boolean): void {
  if (on === low) return;
  low = on;
  for (const fn of listeners) fn();
}
