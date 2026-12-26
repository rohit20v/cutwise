import { useMemo } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { CONSTRAINT_TEXT, makeOrder, type Order } from '../../game/modes/commissions';
import { modesStore, useModes } from '../../game/modes/store';
import type { Nav } from '../App';
import { plural } from '../format';
import { DifficultyMeter, IconButton, Silhouette, Switch, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';
import { startCommission } from '../components/modes/commissionSession';
import { RUSH_BONUS_MS, RUSH_MS, startTimed, TIME_ATTACK_MS, type TimedKind } from '../components/modes/timedRun';
import '../../styles/modes.css';

function OrderCard({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const { level } = order.puzzle;
  const constraint =
    order.constraint === 'par' ? `Max ${plural(level.parCuts, 'cut')}` : order.constraint === 'zerowaste' ? 'Zero waste' : null;
  return (
    <li>
      <button type="button" className="order" onClick={onOpen}>
        <span className="order__shape" aria-hidden="true">
          <Silhouette polys={level.target} color="var(--oak)" />
        </span>
        <span className="order__body">
          <span className="order__line">{order.customer.line}</span>
          <span className="order__meta">
            <DifficultyMeter value={level.difficulty} label={false} />
            <span>{order.puzzle.recipe === 'cutout' ? 'Cut-out' : 'Rebuild'}</span>
            {constraint && (
              <span className="order__tag">
                {constraint}
                <span className="sr-only">. {CONSTRAINT_TEXT[order.constraint]}</span>
              </span>
            )}
          </span>
        </span>
        <Icon name="back" className="order__go" />
      </button>
    </li>
  );
}

export function ModesScreen({ nav }: { nav: Nav }) {
  const data = useModes();
  const orders = useMemo(() => data.commissions.board.map(makeOrder), [data.commissions.board]);
  const tap = (fn: () => void) => () => {
    audio.unlock();
    audio.play('button');
    fn();
  };
  const timed: { kind: TimedKind; icon: 'timer' | 'bolt'; title: string; text: string; best: string }[] = [
    {
      kind: 'timeattack',
      icon: 'timer',
      title: 'Time attack',
      text: `${TIME_ATTACK_MS / 60000} minutes. Solve as many puzzles as you can.`,
      best: data.timeAttackBest ? `Best ${data.timeAttackBest}` : 'No record yet',
    },
    {
      kind: 'rush',
      icon: 'bolt',
      title: 'Rush: one cut',
      text: `${RUSH_MS / 1000} seconds, +${RUSH_BONUS_MS / 1000} s per solve. One cut each.`,
      best: data.rushBest.solved ? `Best ${data.rushBest.solved} · streak ${data.rushBest.streak}` : 'No record yet',
    },
  ];

  return (
    <main className="screen modes">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Commissions</h1>} />
      <div className="modes__scroll">
        <section aria-labelledby="board-h">
          <div className="modes__head">
            <h2 id="board-h">Order board</h2>
            <span className="modes__sub tabular">{data.commissions.done} filled</span>
          </div>
          <p className="modes__note">Finish an order to earn wood chips and XP. Another customer takes its place.</p>
          <ul className="orders">
            {orders.map((o) => (
              <OrderCard key={o.seed} order={o} onOpen={tap(() => startCommission(o, nav))} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="timed-h">
          <div className="modes__head">
            <h2 id="timed-h">Against the clock</h2>
          </div>
          <ul className="orders">
            {timed.map((m) => (
              <li key={m.kind}>
                <button type="button" className="order" onClick={tap(() => startTimed(m.kind, nav))}>
                  <span className="order__icon" aria-hidden="true">
                    <Icon name={m.icon} size={24} />
                  </span>
                  <span className="order__body">
                    <span className="order__line order__line--title">{m.title}</span>
                    <span className="order__meta">{m.text}</span>
                    <span className="order__best tabular">{m.best}</span>
                  </span>
                  <Icon name="back" className="order__go" />
                </button>
              </li>
            ))}
          </ul>
          <div className="setting modes__relaxed">
            <div>
              <div className="setting__label">Relaxed timing</div>
              <div className="setting__desc">No time limit in Time attack and Rush; the clock counts up. Relaxed runs don’t set records.</div>
            </div>
            <Switch label="Relaxed timing" checked={data.relaxed} onChange={(v) => modesStore.update((d) => ({ ...d, relaxed: v }))} />
          </div>
        </section>
      </div>
    </main>
  );
}
