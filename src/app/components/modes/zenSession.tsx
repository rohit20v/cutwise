import type { ComponentType } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import type { LevelDef } from '../../../game/levels/levelTypes';
import type { GameEngine } from '../../../game/engine/GameEngine';
import { modesStore, useModes } from '../../../game/modes/store';
import { makeZen, ZEN_CHIPS, zenNext } from '../../../game/modes/zen';
import { progress } from '../../../game/progression/ProgressManager';
import type { Nav } from '../../App';
import type { GameSession } from '../../session';
import { awardChips } from './payout';

/** The quiet counter. A polite live region: it changes once per solved plank. */
const ZenHud: ComponentType<{ engine: GameEngine }> = () => {
  const { made } = useModes().zen;
  return (
    <span className="chip tabular" role="status" data-testid="zen-count">
      <strong>{made}</strong>&nbsp;{made === 1 ? 'plank' : 'planks'} finished
    </span>
  );
};

/**
 * Zen: planks one after another, the ambient track, a small chip trickle and nothing else.
 * Each plank is generated at the stored difficulty; `zenNext` moves it after a solve.
 */
export function startZen(nav: Nav) {
  const base = (Math.random() * 0xffffffff) >>> 0;
  let current: GameSession | null = null;
  audio.setMusicTrack('dusk');

  const play = (n: number, again?: LevelDef, paid = false) => {
    // A replay keeps the same plank even though the difficulty has moved on.
    const level = again ?? makeZen(base + n * 7919, modesStore.get().zen.level, n);
    let counted = paid;
    const session: GameSession = {
      mode: 'custom',
      boosters: false,
      complete: (engine) => {
        const result = engine.result!;
        let rewards = null;
        // Replaying a plank pays nothing and does not count again.
        if (!counted) {
          counted = true;
          modesStore.zenSolved(zenNext(modesStore.get().zen.level, result.stars, engine.stats.hintsUsed));
          rewards = awardChips(ZEN_CHIPS);
        }
        return { result, newBest: false, previousBest: 0, rewards };
      },
      next: { label: 'Next plank', run: () => play(n + 1) },
      replay: () => play(n, level, counted),
      exit: { label: 'Modes', run: nav.modes },
      // Each plank remounts the game screen: only the latest session's end means leaving Zen.
      onEnd: () => {
        if (current === session) audio.setMusicTrack(progress.settings.musicTrack);
      },
      Hud: ZenHud,
    };
    current = session;
    nav.startGame({ level, label: `Zen · Plank ${n}`, session });
  };
  play(1);
}
