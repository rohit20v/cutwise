import type { ComponentType } from 'react';
import type { GameEngine } from '../../../game/engine/GameEngine';
import { constraintMet, makeOrder, type Order } from '../../../game/modes/commissions';
import { modesStore } from '../../../game/modes/store';
import { useEngineSummary } from '../../../hooks/useStores';
import type { Nav } from '../../App';
import { after, rewardCompletion, type GameStart } from '../../session';

function orderHud(order: Order): ComponentType<{ engine: GameEngine }> {
  return function CommissionHud({ engine }) {
    const s = useEngineSummary(engine);
    const par = order.puzzle.level.parCuts;
    return (
      <>
        <span className="chip">{order.customer.who}</span>
        {order.constraint !== 'none' && (
          <span className={`chip ${order.constraint === 'par' && s.cuts > par ? 'chip--over' : ''}`}>
            {order.constraint === 'par' ? `Max ${par} ${par === 1 ? 'cut' : 'cuts'}` : 'Zero waste'}
          </span>
        )}
      </>
    );
  };
}

/** Opens one commission in the game screen. */
export function startCommission(order: Order, nav: Nav) {
  const { level } = order.puzzle;
  const again = () => startCommission(order, nav);
  const start: GameStart = {
    level,
    label: `Commission ${modesStore.get().commissions.done + 1}`,
    session: {
      mode: 'commission',
      complete: (engine) => {
        const result = engine.result!;
        const met = constraintMet(order, result.cuts, result.wasteArea);
        if (!met) return { result, newBest: false, previousBest: 0, rewards: null };
        modesStore.completeOrder(order.seed);
        return after(rewardCompletion(engine, 'commission', level.id), (rewards) => ({ result, newBest: false, previousBest: 0, rewards }));
      },
      // Unmet constraint keeps the order open: the sheet's main action retries it.
      get next() {
        const board = modesStore.get().commissions.board;
        const open = board.some((o) => o.seed === order.seed);
        if (open) return { label: 'Try again', run: again };
        return { label: 'Next order', run: () => startCommission(makeOrder(board[0]), nav) };
      },
      replay: again,
      exit: { label: 'Commissions', run: nav.modes },
      Hud: orderHud(order),
    },
  };
  nav.startGame(start);
}
