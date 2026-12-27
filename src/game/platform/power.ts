/**
 * Battery saver. `lowPower()` is true when effects, the flourish and music should be reduced:
 * the player chose "On", or chose "Auto" and the device is low on battery (≤ 20 %, not charging)
 * or asks for less data (Save-Data / prefers-reduced-data). Detection is event-driven, never polled,
 * and every API is feature-detected.
 */
export type BatterySaver = 'auto' | 'on' | 'off';

type Listener = () => void;
const listeners = new Set<Listener>();
let low = false;
let mode: BatterySaver = 'auto';
let deviceLow = false;

export const LOW_BATTERY = 0.2;

export const lowPower = (): boolean => low;

export function subscribePower(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Set the effective state and notify subscribers. */
export function setLowPower(on: boolean): void {
  if (on === low) return;
  low = on;
  for (const fn of listeners) fn();
}

const apply = () => setLowPower(mode === 'on' || (mode === 'auto' && deviceLow));

/** The player's choice (Settings). */
export function setBatterySaver(next: BatterySaver): void {
  mode = next;
  apply();
}

interface BatteryLike extends EventTarget {
  level: number;
  charging: boolean;
}
interface ConnectionLike extends EventTarget {
  saveData?: boolean;
}
type PowerNavigator = Navigator & { getBattery?: () => Promise<BatteryLike>; connection?: ConnectionLike };

/** Is the battery low and not charging? Pure, for tests. */
export const batteryIsLow = (b: { level: number; charging: boolean }): boolean => !b.charging && b.level <= LOW_BATTERY;

/** Watch the battery and data-saver signals until the returned function is called. Never throws. */
export function startPowerDetection(): () => void {
  const off: (() => void)[] = [];
  let stopped = false;
  let battery = false;
  let data = false;
  const update = () => {
    deviceLow = battery || data;
    apply();
  };
  const on = (t: EventTarget, types: string[], fn: () => void) => {
    for (const type of types) t.addEventListener(type, fn);
    off.push(() => types.forEach((type) => t.removeEventListener(type, fn)));
  };
  try {
    const nav = typeof navigator === 'undefined' ? undefined : (navigator as PowerNavigator);
    const mq = globalThis.matchMedia?.('(prefers-reduced-data: reduce)');
    const readData = () => {
      data = !!nav?.connection?.saveData || !!mq?.matches;
      update();
    };
    if (nav?.connection) on(nav.connection, ['change'], readData);
    if (mq) on(mq, ['change'], readData);
    readData();
    nav?.getBattery?.().then(
      (b) => {
        if (stopped) return;
        const read = () => {
          battery = batteryIsLow(b);
          update();
        };
        on(b, ['levelchange', 'chargingchange'], read);
        read();
      },
      () => {},
    );
  } catch {
    /* unsupported: stay at the player's choice */
  }
  return () => {
    stopped = true;
    off.forEach((f) => f());
    battery = data = false;
    update();
  };
}
