import { useEffect, useRef } from 'react';
import type { GameEngine } from '../../game/engine/GameEngine';
import { PointerController } from '../../game/input/PointerController';
import { progress } from '../../game/progression/ProgressManager';
import { GameRenderer } from '../../game/rendering/GameRenderer';

declare global {
  interface Window {
    /** Debug/E2E hook (dev builds or ?debug). */
    __cutwise?: { engine: GameEngine; renderer: GameRenderer };
  }
}

/** Hosts the PixiJS canvas. React never re-renders this during gameplay. */
export function GameCanvas({ engine }: { engine: GameEngine }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new GameRenderer();
    let controller: PointerController | null = null;
    let cancelled = false;
    const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    renderer.reducedMotion = !!motion?.matches;

    void renderer.init(el).then(() => {
      if (cancelled) return;
      renderer.attach(engine);
      controller = new PointerController(engine, renderer, { snapping: () => progress.settings.cutSnapping });
      if (import.meta.env.DEV || location.search.includes('debug')) window.__cutwise = { engine, renderer };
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
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      controller?.destroy();
      renderer.destroy();
      if (window.__cutwise?.engine === engine) delete window.__cutwise;
    };
  }, [engine]);

  return <div ref={host} className="board__canvas" data-testid="board" />;
}
