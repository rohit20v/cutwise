import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import { testAdStore, type TestAdRequest } from '../../../game/ads/test';
import '../../../styles/ads.css';
import { useSuppressAds } from './suppress';

const SECONDS = 5;

function Modal({ req }: { req: TestAdRequest }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [left, setLeft] = useState(SECONDS);
  const done = left <= 0;
  const finish = () => req.resolve(done ? 'rewarded' : 'dismissed');
  useDialog(ref, { onEscape: finish, initialFocus: '[data-autofocus]' });
  useSuppressAds(true);
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, [done]);

  return (
    <div className="scrim scrim--center">
      <div ref={ref} className="ad-modal dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>Test ad · no real ad network</h2>
        <p className="ad-sheet__text">Stand-in for a rewarded video, shown only in development builds.</p>
        <div className="ad-modal__screen" aria-hidden="true">
          {done ? '✓' : left}
        </div>
        {/* Announced once at start and once at the end, not every second. */}
        <p className="sr-only" role="status">
          {done ? 'Reward ready.' : `Reward ready in ${SECONDS} seconds.`}
        </p>
        <button type="button" className={`btn btn-block ${done ? 'btn-primary' : 'btn-secondary'}`} data-autofocus onClick={finish}>
          {done ? 'Collect reward' : 'Close (no reward)'}
        </button>
      </div>
    </div>
  );
}

/** Mounted once by App; renders the DEV test provider's rewarded ad when one is requested. */
export function AdHost() {
  const req = useSyncExternalStore(testAdStore.subscribe, testAdStore.get);
  return req ? <Modal key={req.placement} req={req} /> : null;
}
