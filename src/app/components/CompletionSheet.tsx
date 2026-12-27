import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { StoryCard } from './StoryCard';
import { audio } from '../../game/audio/AudioManager';
import type { Attempt, BoostSummary } from '../../game/boosters/attempt';
import type { Rewards } from '../../game/meta/meta';
import type { SessionAction } from '../session';
import type { LevelResult } from '../../game/engine/scoring';
import type { LevelDef } from '../../game/levels/levelTypes';
import { closeCalls, type CloseCall } from './closeCall';
import { bossChapter } from '../../game/levels/levelIndex';
import { opensWorkshop, RANK_TITLES, unlocksBetween, type TrackId } from '../../game/meta/rank';
import { haptics } from '../../game/platform/haptics';
import { useDialog } from '../../hooks/useDialog';
import { prefersReducedMotion } from '../../hooks/motion';
import { Icon, type IconName } from './Icon';
import { Medal } from './Medal';
import { BoosterIcon } from './boosters/BoosterIcon';
import { CrateCard } from './boosters/CrateCard';
import { StreakKeeper } from './boosters/StreakKeeper';
import '../../styles/boosters.css';
import '../../styles/juice.css';

export interface CompletionInfo {
  result: LevelResult;
  newBest: boolean;
  previousBest: number;
  /** Chips/XP/streak/achievements granted for this completion (meta). */
  rewards: Rewards | null;
  /** Boosters that shaped this payout (Golden Saw, Par Shield). */
  boost?: BoostSummary;
  /** Timed modes: seconds left on the clock when the puzzle was solved (omit when untimed or relaxed). */
  secondsLeft?: number;
}

/** Choreography (ms after the sheet opens). */
const SCORE_AT = 300;
const SCORE_MS = 900;
const STAR_AT = 450;
const STAR_GAP = 250;
const REWARDS_AT = 1300;
const REWARDS_MS = 700;
const MOMENT_GAP = 450;
const ACHIEVEMENT_GAP = 700;

/** A milestone folded into the sheet: chapter complete, rank up, streak record, Master Craftsman stamp. */
interface Moment {
  kind: 'chapter' | 'rank' | 'streak' | 'stamp' | 'close';
  title: string;
  detail: string;
  /** What the badge shows: an icon, or the new rank number. */
  badge: IconName | number;
  /** Rank-ups that open Workshop Rules levels offer a way straight there. */
  tryWorkshop?: boolean;
}

function momentsOf(rw: Rewards | null, close: CloseCall[]): Moment[] {
  const out: Moment[] = [];
  if (close.length) out.push({ kind: 'close', title: `Close call · ${close[0].label}`, detail: close.length > 1 ? close.slice(1).map((c) => c.label).join(' · ') : close[0].detail, badge: 'stamp' });
  if (!rw) return out;
  if (rw.chapter) out.push({ kind: 'chapter', title: `Chapter ${rw.chapter.number} complete`, detail: `${rw.chapter.title} · +${rw.chapter.bonus} bonus chips`, badge: 'trophy' });
  if (rw.rankUp) {
    const unlocks = unlocksBetween(rw.rankUp.from, rw.rankUp.to);
    out.push({
      kind: 'rank',
      title: `Rank ${rw.rankUp.to} · ${RANK_TITLES[rw.rankUp.to - 1]}`,
      detail: unlocks.length ? `Unlocked: ${unlocks.join(', ')}` : 'Workshop rank up',
      badge: rw.rankUp.to,
      tryWorkshop: opensWorkshop(rw.rankUp.from, rw.rankUp.to),
    });
  }
  if (rw.streakMilestone) out.push({ kind: 'streak', title: `${rw.streakMilestone} in a row`, detail: 'A new best streak of three-star clears', badge: 'flame' });
  if (rw.stamp?.status === 'earned') out.push({ kind: 'stamp', title: `Stamp earned · ${rw.stamp.goal}`, detail: `Master Craftsman · +${rw.stamp.chips} chips`, badge: 'stamp' });
  return out;
}


/** Counts 0 → `to` with an ease-out; returns `to` immediately under reduced motion. */
function useCountUp(to: number, delay: number, ms: number, reduced: boolean): number {
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let t0 = 0;
    const timer = window.setTimeout(() => {
      const step = (now: number) => {
        t0 ||= now;
        const k = Math.min(1, (now - t0) / ms);
        setV(Math.round(to * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, ms, reduced]);
  return v;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const units = (v: number) => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : v.toFixed(1));

export function CompletionSheet({
  level,
  levelLabel,
  info,
  next,
  onReplay,
  exit,
  onWatchReplay,
  onWatchSolution,
  share,
  onTrack,
  boosters,
}: {
  level: LevelDef;
  levelLabel: string;
  info: CompletionInfo;
  next: SessionAction | null;
  onReplay: () => void;
  exit: SessionAction;
  /** Ghost replay of the player's own solution (shown when provided). */
  onWatchReplay?: () => void;
  /** Replay of the intended solution (shown when provided). */
  onWatchSolution?: () => void;
  /** Share button (built by the game screen, which owns the engine). */
  share?: ReactNode;
  /** Open Level select on a track. */
  onTrack?: (track: TrackId) => void;
  /** Booster offers (Lucky crate, Streak Keeper). Omitted in sessions that opt out of boosters. */
  boosters?: { attempt: Attempt; crate: boolean };
}) {
  const r = info.result;
  const rw = info.rewards;
  const boost = info.boost;
  const [reduced] = useState(prefersReducedMotion);
  const score = useCountUp(r.score, SCORE_AT, SCORE_MS, reduced);
  const chips = useCountUp(rw?.chips ?? 0, REWARDS_AT, REWARDS_MS, reduced);
  const boss = !!bossChapter(level.id);
  const moments = useMemo(() => momentsOf(rw, closeCalls(r, boss, info.secondsLeft)), [rw, r, boss, info.secondsLeft]);
  // The chapter moment already says it; skip the matching "chapter complete" achievement row.
  const achievements = useMemo(() => (rw?.achievements ?? []).filter((a) => a.id !== `chapter-${rw?.chapter?.id}`), [rw]);
  const [shownAchievements, setShownAchievements] = useState(reduced ? achievements.length : 0);
  const [heard, setHeard] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Level is solved: there is nothing to "dismiss" back to, so Escape is deliberately ignored.
  useDialog(ref, { initialFocus: '[data-autofocus]' });

  // Sounds and haptics follow the visual beats: stars, then rewards, rank-up, achievements.
  useEffect(() => {
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    for (let i = 0; i < r.stars; i++) {
      at(STAR_AT + i * STAR_GAP, () => {
        audio.play('star', { step: i });
        haptics.pattern('star');
      });
    }
    const t = REWARDS_AT + REWARDS_MS;
    moments.forEach((m, i) => {
      at(t + i * MOMENT_GAP, () => {
        if (m.kind === 'close') audio.play('ovation');
        else if (m.kind === 'rank') audio.play('rankup');
        else audio.play(m.kind === 'streak' ? 'streak' : 'achievement');
        haptics.pattern(m.kind === 'rank' ? 'rankup' : m.kind === 'chapter' ? 'solve' : 'achievement');
      });
      // Screen readers hear each moment as it lands (all at once under reduced motion).
      at(reduced ? 0 : t + i * MOMENT_GAP, () => setHeard((n) => Math.max(n, i + 1)));
    });
    if (rw) {
      if (rw.chips > 0) at(REWARDS_AT, () => audio.play('coin'));
      if (rw.streak >= 2 && r.stars === 3 && !rw.streakMilestone) at(REWARDS_AT, () => audio.play('streak'));
      achievements.forEach((_, i) =>
        at(t + moments.length * MOMENT_GAP + i * ACHIEVEMENT_GAP, () => {
          setShownAchievements((n) => Math.max(n, i + 1));
          audio.play('achievement');
          haptics.pattern('achievement');
        }),
      );
    }
    return () => timers.forEach(window.clearTimeout);
  }, [r.stars, rw, moments, achievements, reduced]);

  const tap = (fn: () => void) => () => {
    audio.play('button');
    fn();
  };
  const headline = r.underPar ? 'Better than the book' : r.stars === 3 ? (r.wasteArea === 0 ? 'Flawless' : 'Clean work') : r.stars === 2 ? 'Nicely done' : 'Solved';

  return (
    <div className="scrim">
      <div ref={ref} className="sheet complete dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="eyebrow">
          {levelLabel} · {level.name}
        </div>
        <h2 id={titleId} style={{ marginTop: 6 }}>
          <span className="sr-only">Level complete. </span>
          {headline}
        </h2>
        {level.story && <StoryCard story={level.story} phase="thanks" />}
        <div className="complete__stars" role="img" aria-label={`${r.stars} of 3 stars`} style={{ '--star-at': `${STAR_AT}ms`, '--star-gap': `${STAR_GAP}ms` } as CSSProperties}>
          {[0, 1, 2].map((i) => (
            <Icon key={i} name="star" filled className={i < r.stars ? 'on' : ''} />
          ))}
        </div>
        {r.underPar && (
          <div className="complete__medal" data-testid="under-par">
            <span className="complete__stamp" style={{ animationDelay: `${STAR_AT + r.stars * STAR_GAP}ms` }}>
              <Medal size="lg" decorative />
            </span>
            <p>
              <strong>Under par</strong> — you beat the designers' {r.parCuts}-cut solution with {r.cuts}.
            </p>
          </div>
        )}
        <div className="complete__score tabular" data-testid="score" data-final={r.score} aria-hidden="true">
          {score}
        </div>
        <p className="sr-only">Score {r.score}</p>
        {info.newBest && info.previousBest > 0 && <div className="complete__best">New best</div>}

        {rw && (rw.chips > 0 || rw.xp > 0 || rw.streak >= 2 || boost?.golden || boost?.shield) && (
          <ul className="rewards" aria-label="Rewards">
            {rw.chips > 0 && (
              <li className="reward tabular">
                <Icon name="chips" size={16} />
                <span className="sr-only">
                  +{rw.chips} chips{rw.chipMult > 1 ? `, level chips multiplied by ${rw.chipMult}` : ''}
                </span>
                <span aria-hidden="true">+{chips} chips{rw.chipMult > 1 ? ` (level ×${rw.chipMult})` : ''}</span>
              </li>
            )}
            {rw.xp > 0 && <li className="reward tabular">+{rw.xp} XP{boost?.golden ? ' ×2' : ''}</li>}
            {boost?.golden && (
              <li className="reward reward--gold" data-testid="golden-badge">
                <BoosterIcon id="golden" size={16} /> Golden Saw
              </li>
            )}
            {boost?.shield && (
              <li className="reward" data-testid="shield-badge">
                <BoosterIcon id="shield" size={16} /> Par Shield used
                <span className="sr-only">{boost.shield === 'saved' ? '. It kept your three stars.' : '. It was not needed.'}</span>
              </li>
            )}
            {rw.streak >= 2 && (
              <li className="reward reward--streak tabular">
                <Icon name="flame" size={16} /> {rw.streak} in a row
              </li>
            )}
          </ul>
        )}
        {rw?.stamp?.status === 'open' && (
          <p className="complete__goal" data-testid="stamp-goal">
            <Icon name="stamp" size={16} /> <span>Stamp goal: <strong>{rw.stamp.goal}</strong> — try it</span>
          </p>
        )}
        {moments.length > 0 && (
          <>
            <ul className="moments" aria-label="Milestones">
              {moments.map((m, i) => (
                <li key={m.kind} className={`moment moment--${m.kind}`} style={{ '--at': `${REWARDS_AT + REWARDS_MS + i * MOMENT_GAP}ms` } as CSSProperties}>
                  <span className="moment__badge tabular" aria-hidden="true">
                    {typeof m.badge === 'number' ? m.badge : <Icon name={m.badge} size={22} />}
                  </span>
                  <span className="moment__text">
                    <strong>{m.title}</strong>
                    <span>{m.detail}</span>
                    {m.tryWorkshop && onTrack && (
                      <button className="btn btn-secondary moment__try" onClick={tap(() => onTrack('workshop'))}>
                        Try it in Workshop Rules
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="sr-only" role="status">
              {moments.slice(0, heard).map((m) => `${m.title}. ${m.detail}.`).join(' ')}
            </p>
          </>
        )}
        {achievements.length > 0 && (
          <div className="achievements" role="status">
            {achievements.slice(0, shownAchievements).map((a) => (
              <div key={a.id} className="achievement">
                <Icon name="star" size={16} filled />
                <div>
                  <strong>{a.title}</strong>
                  <span>{a.description}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="stats">
          <div className="stat">
            <div className="stat__value tabular">
              {r.cuts}
              <span style={{ color: 'var(--text-3)', fontWeight: 500 }}> / {r.parCuts}</span>
            </div>
            <div className="stat__label">Cuts</div>
            <div className="stat__note">{r.underPar ? `${r.parCuts - r.cuts} under par` : r.cuts <= r.parCuts ? 'at par' : `${r.cuts - r.parCuts} over par`}</div>
          </div>
          <div className="stat">
            <div className="stat__value tabular">{pct(r.efficiency)}</div>
            <div className="stat__label">Wood used</div>
            <div className="stat__note">
              {units(r.usedArea)} of {units(r.plankArea)} u²
            </div>
          </div>
          <div className="stat">
            <div className="stat__value tabular">{pct(r.wastePct)}</div>
            <div className="stat__label">Waste</div>
            <div className="stat__note">{r.wasteArea === 0 ? 'zero offcuts' : `${units(r.wasteArea)} u² offcut`}</div>
          </div>
        </div>
        <p className="score-explain">Score = 500 for a correct build + up to 300 for cuts at par + up to 200 for wood used{r.underPar ? ', + 150 under-par bonus' : ''}.</p>

        {boosters && rw && rw.brokenStreak >= 3 && <StreakKeeper broken={rw.brokenStreak} attempt={boosters.attempt} />}
        {boosters?.crate && <CrateCard attempt={boosters.attempt} />}

        {(onWatchReplay || onWatchSolution || share) && (
          <div className="sheet__row complete__extras">
            {onWatchReplay && (
              <button className="btn btn-ghost" onClick={tap(onWatchReplay)}>
                <Icon name="play" size={16} /> My cuts
              </button>
            )}
            {onWatchSolution && (
              <button className="btn btn-ghost" onClick={tap(onWatchSolution)}>
                <Icon name="play" size={16} /> Solution
              </button>
            )}
            {share}
          </div>
        )}

        {/* Pinned to the bottom of the sheet so "Next" stays in reach however many moments are above. */}
        <div className="sheet__actions complete__actions">
          {next && (
            <button className="btn btn-primary btn-block" onClick={tap(next.run)} data-autofocus>
              {next.label}
            </button>
          )}
          <div className="sheet__row">
            <button className="btn btn-secondary" onClick={tap(onReplay)}>
              Replay
            </button>
            <button className="btn btn-secondary" onClick={tap(exit.run)}>
              {exit.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
