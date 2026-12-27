import { useMemo } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { CONSTRAINT_TEXT, makeOrder, type Order } from '../../game/modes/commissions';
import { modesStore, useModes } from '../../game/modes/store';
import { CLEAR_CHIPS, daysLeft, THREE_STAR_CHIPS, weekLabel, weekOf } from '../../game/modes/weekly';
import { SPEED_BEST_BONUS, SPEED_CHIP_CAP, SPEED_MS } from '../../game/modes/speedcut';
import { ZEN_CHIPS } from '../../game/modes/zen';
import type { Nav } from '../App';
import { plural } from '../format';
import { DifficultyMeter, IconButton, Silhouette, Switch, TopBar } from '../components/Common';
import { Icon } from '../components/Icon';
import { startCommission } from '../components/modes/commissionSession';
import { startWeekly, stars } from '../components/modes/weeklySession';
import { startZen } from '../components/modes/zenSession';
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
  const week = useMemo(() => weekOf(new Date()), []);
  const left = daysLeft(week, new Date());
  const mine = data.weekly.find((w) => w.week === week.id);
  const past = data.weekly.filter((w) => w.week !== week.id && w.stars > 0);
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
    {
      kind: 'speedcut',
      icon: 'bolt',
      title: 'Speed cut',
      text: `${SPEED_MS / 1000} seconds of small planks, each one instantly after the last. An at-par solve scores double. Up to ${SPEED_CHIP_CAP} chips a run, +${SPEED_BEST_BONUS} for a new best.`,
      best: data.speedBest.score ? `Best ${data.speedBest.score} · ${data.speedBest.solved} planks` : 'No record yet',
    },
  ];

  return (
    <main className="screen modes">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Modes</h1>} />
      <div className="modes__scroll">
        <section aria-labelledby="weekly-h">
          <div className="modes__head">
            <h2 id="weekly-h">This week</h2>
            <span className="modes__sub tabular">
              {weekLabel(week.id)} · ends in {left} {left === 1 ? 'day' : 'days'}
            </span>
          </div>
          <ul className="orders">
            <li>
              <button type="button" className="order order--boss" onClick={tap(() => startWeekly(nav))}>
                <span className="order__icon" aria-hidden="true">
                  <Icon name="trophy" size={24} />
                </span>
                <span className="order__body">
                  <span className="order__line order__line--title">Weekly boss plank</span>
                  <span className="order__meta">One brutal plank, the same for everyone. Four cuts, nothing wasted.</span>
                  <span className="order__best tabular">
                    {mine && mine.stars > 0 ? (
                      <>
                        <span aria-hidden="true">Best {stars(mine.stars)}</span>
                        <span className="sr-only">Best {mine.stars} stars</span> · {plural(mine.cuts, 'cut')}
                      </>
                    ) : (
                      `Not cleared yet · ${CLEAR_CHIPS} chips, ${THREE_STAR_CHIPS} more for three stars`
                    )}
                  </span>
                </span>
                <Icon name="back" className="order__go" />
              </button>
            </li>
          </ul>
          <h3 className="modes__sub-h">Hall of fame</h3>
          {past.length ? (
            <ol className="hall">
              {past.slice(0, 12).map((w) => (
                <li key={w.week} className="hall__row tabular">
                  <span>
                    {weekLabel(w.week)} <span className="hall__year">{Math.floor(w.week / 100)}</span>
                  </span>
                  <span>
                    <span aria-hidden="true" className="hall__stars">{stars(w.stars)}</span>
                    <span className="sr-only">{w.stars} stars</span> · {plural(w.cuts, 'cut')}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="modes__note">Weeks you clear are kept here.</p>
          )}
        </section>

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
              <div className="setting__desc">No time limit in Time attack, Rush and Speed cut; the clock counts up. Relaxed runs don’t set records.</div>
            </div>
            <Switch label="Relaxed timing" checked={data.relaxed} onChange={(v) => modesStore.update((d) => ({ ...d, relaxed: v }))} />
          </div>
        </section>

        <section aria-labelledby="zen-h">
          <div className="modes__head">
            <h2 id="zen-h">Unwind</h2>
          </div>
          <ul className="orders">
            <li>
              <button type="button" className="order" onClick={tap(() => startZen(nav))}>
                <span className="order__icon" aria-hidden="true">
                  <Icon name="music" size={24} />
                </span>
                <span className="order__body">
                  <span className="order__line order__line--title">Zen</span>
                  <span className="order__meta">Endless planks. No clock, no par, no boosters. Ambient music.</span>
                  <span className="order__best tabular">
                    {data.zen.made ? `${data.zen.made} ${data.zen.made === 1 ? 'plank' : 'planks'} finished` : 'No planks finished yet'} · {ZEN_CHIPS} chips a plank
                  </span>
                </span>
                <Icon name="back" className="order__go" />
              </button>
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
