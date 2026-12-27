import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../../game/engine/GameEngine';
import { PointerController } from '../../game/input/PointerController';
import { progress } from '../../game/progression/ProgressManager';
import { GameRenderer } from '../../game/rendering/GameRenderer';
import { prefersReducedMotion, subscribeReducedMotion } from '../../hooks/motion';

declare global {
  interface Window {
    /** Debug/E2E hook (dev builds only). */
    __cutwise?: { engine: GameEngine; renderer: GameRenderer };
  }
}

let loggedInitError = false;

/** Hosts the PixiJS canvas. React never re-renders this during gameplay. */
export function GameCanvas({ engine, onRenderer }: { engine: GameEngine; /** Called with the live renderer once it is ready, and with null when it goes away (booster overlays). */ onRenderer?: (r: GameRenderer | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const notify = useRef(onRenderer);
  notify.current = onRenderer;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new GameRenderer();
    let controller: PointerController | null = null;
    let cancelled = false;
    // OS setting or the in-app Motion setting; re-read when either changes.
    const syncMotion = () => (renderer.reducedMotion = prefersReducedMotion());
    syncMotion();
    const unsubMotion = subscribeReducedMotion(syncMotion);

    void renderer.init(el).then(() => {
      if (cancelled) return;
      setFailed(false);
      renderer.attach(engine);
      controller = new PointerController(engine, renderer, { snapping: () => progress.settings.cutSnapping });
      notify.current?.(renderer);
      if (import.meta.env.DEV) window.__cutwise = { engine, renderer };
    }).catch((err: unknown) => {
      if (cancelled) return;
      if (!loggedInitError) {
        loggedInitError = true;
        console.error('[cutwise] board renderer failed to start', err);
      }
      setFailed(true);
    });

    const onVis = () => {
      if (document.hidden) {
        controller?.cancel();
        renderer.pause();
      } else renderer.resume();
    };
    const onBlur = () => controller?.cancel();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    return () => {
      cancelled = true;
      notify.current?.(null);
      unsubMotion();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      controller?.destroy();
      renderer.destroy();
      if (import.meta.env.DEV && window.__cutwise?.engine === engine) delete window.__cutwise;
    };
  }, [engine, attempt]);

  return (
    <div ref={host} className="board__canvas" data-testid="board">
      {failed && (
        <div
          role="alert"
          data-testid="board-fallback"
          style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center', color: 'var(--text-2)' }}
        >
          <p style={{ margin: 0 }}>This device couldn’t start the game board.</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
