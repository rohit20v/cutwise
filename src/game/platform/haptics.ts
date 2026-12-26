/**
 * Small haptics abstraction. Uses Capacitor's Haptics plugin when the native bridge exposes
 * it (install `@capacitor/haptics` to enable), otherwise the Web Vibration API, otherwise
 * nothing. Never throws.
 */
export type ImpactStyle = 'light' | 'medium' | 'heavy';
export type NotifyType = 'success' | 'warning';
export type HapticPattern = 'perfect' | 'combo' | 'star' | 'solve' | 'rankup' | 'achievement' | 'fail' | 'tick';

interface CapacitorHapticsPlugin {
  impact(opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<void>;
  notification(opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }): Promise<void>;
}

type Native = { impact: ImpactStyle } | { notify: 'SUCCESS' | 'WARNING' | 'ERROR' };

/** Web Vibration patterns (ms, alternating vibrate/pause) and their native equivalents. */
const PATTERNS: Record<Exclude<HapticPattern, 'combo'>, { vibrate: number | number[]; native: Native }> = {
  perfect: { vibrate: [8, 30, 14], native: { impact: 'medium' } },
  star: { vibrate: 9, native: { impact: 'light' } },
  solve: { vibrate: [12, 60, 18, 60, 30], native: { notify: 'SUCCESS' } },
  rankup: { vibrate: [14, 50, 14, 50, 28], native: { notify: 'SUCCESS' } },
  achievement: { vibrate: [10, 40, 20], native: { notify: 'SUCCESS' } },
  fail: { vibrate: [30, 40, 30], native: { notify: 'ERROR' } },
  tick: { vibrate: 5, native: { impact: 'light' } },
};

function nativePlugin(): CapacitorHapticsPlugin | null {
  const cap = (globalThis as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { Haptics?: CapacitorHapticsPlugin } } })
    .Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Haptics) return cap.Plugins.Haptics;
  return null;
}

/** navigator.vibrate is missing on iOS Safari and can throw in sandboxed iframes. */
function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* unavailable */
  }
}

class Haptics {
  enabled = true;

  impact(style: ImpactStyle = 'light') {
    if (!this.enabled) return;
    try {
      const native = nativePlugin();
      if (native) {
        void native.impact({ style: style.toUpperCase() as 'LIGHT' | 'MEDIUM' | 'HEAVY' }).catch(() => {});
        return;
      }
      vibrate(style === 'heavy' ? 24 : style === 'medium' ? 14 : 7);
    } catch {
      /* unavailable */
    }
  }

  notify(type: NotifyType) {
    if (!this.enabled) return;
    try {
      const native = nativePlugin();
      if (native) {
        void native.notification({ type: type === 'success' ? 'SUCCESS' : 'WARNING' }).catch(() => {});
        return;
      }
      vibrate(type === 'success' ? [12, 60, 18] : [30, 40, 30]);
    } catch {
      /* unavailable */
    }
  }

  /** Named moment pattern. `step` (combo count) strengthens 'combo', capped at 5. */
  pattern(name: HapticPattern, step = 0) {
    if (!this.enabled) return;
    try {
      let p = name === 'combo' ? undefined : PATTERNS[name];
      if (name === 'combo') {
        const k = Math.min(Math.max(step, 1), 5);
        p = { vibrate: [8 + k * 3, 30, 14 + k * 4], native: { impact: k >= 4 ? 'heavy' : 'medium' } };
      }
      if (!p) return;
      const native = nativePlugin();
      if (native) {
        const n = p.native;
        const call = 'impact' in n ? native.impact({ style: n.impact.toUpperCase() as 'LIGHT' | 'MEDIUM' | 'HEAVY' }) : native.notification({ type: n.notify });
        void call.catch(() => {});
        return;
      }
      vibrate(p.vibrate);
    } catch {
      /* unavailable */
    }
  }
}

export const haptics = new Haptics();