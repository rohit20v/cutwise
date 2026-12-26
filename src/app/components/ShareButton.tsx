import { useState } from 'react';
import type { GameEngine } from '../../game/engine/GameEngine';
import type { LevelDef } from '../../game/levels/levelTypes';
import { Icon } from './Icon';

/** Share the solved board as an image. The card and share code load on first click only. */
export function ShareButton({ engine, level, label, announce }: { engine: GameEngine; level: LevelDef; label: string; announce: (text: string) => void }) {
  const [busy, setBusy] = useState(false);

  const onClick = async () => {
    const result = engine.result;
    if (busy || !result) return;
    setBusy(true);
    try {
      const { shareResult } = await import('../../game/share/share');
      const outcome = await shareResult({
        label,
        levelName: level.name,
        target: level.target,
        pieces: engine.pieces.map((p) => ({ shape: p.shape, transform: { ...p.transform }, material: p.material })),
        result,
      });
      if (outcome === 'shared') announce('Result shared');
      else if (outcome === 'downloaded') announce('Result image saved');
      else if (outcome === 'failed') announce('Could not create the image');
    } catch {
      announce('Could not create the image');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="btn btn-ghost" onClick={onClick} aria-disabled={busy || undefined} aria-busy={busy}>
      <Icon name="share" size={16} /> {busy ? 'Preparing…' : 'Share'}
    </button>
  );
}
