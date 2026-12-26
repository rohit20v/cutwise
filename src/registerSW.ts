interface CapacitorGlobal {
  Capacitor?: { isNativePlatform?: () => boolean };
}

/** Registers the offline service worker in production web builds (not inside Capacitor native shells). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if ((window as unknown as CapacitorGlobal).Capacitor?.isNativePlatform?.()) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* offline support is best-effort */
    });
  });
}
