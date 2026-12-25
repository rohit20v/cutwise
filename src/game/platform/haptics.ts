/**
 * Small haptics abstraction. Uses Capacitor's Haptics plugin when the native bridge exposes
 * it (install `@capacitor/haptics` to enable), otherwise the Web Vibration API, otherwise
 * nothing. Never throws.
 */
export type ImpactStyle = 'light' | 'medium' | 'heavy';
export type NotifyType = 'success' | 'warning';

interface CapacitorHapticsPlugin {
  impact(opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<void>;
  notification(opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }): Promise<void>;
}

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
}

export const haptics = new Haptics();
