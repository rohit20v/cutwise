import { lazy, Suspense, useEffect, useState } from 'react';

/** The plans (and the geometry they need) load only on wide screens, after first paint. */
const Plans = lazy(() => import('./BackdropPlans'));

const DESKTOP = '(min-width: 1100px)';

export function Backdrop() {
  const [desktop, setDesktop] = useState(() => globalThis.matchMedia?.(DESKTOP).matches ?? false);
  useEffect(() => {
    const m = globalThis.matchMedia?.(DESKTOP);
    if (!m) return;
    const sync = () => setDesktop(m.matches);
    m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, []);
  return desktop ? (
    <Suspense fallback={null}>
      <Plans />
    </Suspense>
  ) : null;
}
