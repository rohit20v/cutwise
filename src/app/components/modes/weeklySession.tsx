import type { ComponentType } from 'react';
import { UNDOS_PER_ATTEMPT } from '../../../game/meta/undos';
import type { GameEngine } from '../../../game/engine/GameEngine';
import { modesStore, useModes } from '../../../game/modes/store';
import { makeWeekly, weekLabel, weekOf, type WeekId } from '../../../game/modes/weekly';
import type { Nav } from '../../App';
import type { GameSession } from '../../session';
import { awardChips } from './payout';

export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

function weeklyHud(week: WeekId): ComponentType<{ engine: GameEngine }> {
  return function WeeklyHud() {
    const best = useModes().weekly.find((w) => w.week === week);
    return (
      <>
        <span className="chip">{weekLabel(week)}</span>
        {best && best.stars > 0 && (
          <span className="chip tabular">
            <span aria-hidden="true">Best {stars(best.stars)}</span>
            <span className="sr-only">Best {best.stars} stars in {best.cuts} cuts</span>
          </span>
        )}
      </>
    );
  };
}

/** Opens this week's boss plank. Retries are free; chips are paid once per week (see weekly.ts). */
export function startWeekly(nav: Nav) {
  const week = weekOf(new Date()).id;
  const { level } = makeWeekly(week);
  const again = () => startWeekly(nav);
  const session: GameSession = {
    mode: 'custom',
    undos: UNDOS_PER_ATTEMPT,
    complete: (engine) => {
      const result = engine.result!;
      const { chips, newBest, previous } = modesStore.weeklyCleared(week, { stars: result.stars, cuts: result.cuts, score: result.score });
      return { result, newBest, previousBest: previous?.score ?? 0, rewards: awardChips(chips) };
    },
    next: null,
    replay: again,
    exit: { label: 'Modes', run: nav.modes },
    Hud: weeklyHud(week),
  };
  nav.startGame({ level, label: weekLabel(week), session });
}
