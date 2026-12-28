/**
 * A timed run (Time attack or Rush). One run spans many GameScreen mounts, so its clock and
 * counters live here, outside React (GameSession.onEnd stops the clock when the player leaves).
 * The clock only advances while the page is visible, no
 * dialog (pause menu, completion sheet) is open and the player has not just solved a puzzle.
 * "Relaxed timing" removes the limit entirely (WCAG 2.2.1): the clock counts up instead, and the
 * player ends the run with Finish.
 */
import { audio } from '../../../game/audio/AudioManager';
import { SECOND_CHANCE_MS } from '../../../game/boosters/ids';
import type { GameEngine } from '../../../game/engine/GameEngine';
import { generatePuzzle } from '../../../game/modes/generator';
import { modesStore } from '../../../game/modes/store';
import { SPEED_ADVANCE_MS, SPEED_MS, SPEED_SKIP_MS, speedChips, speedCutLevel, speedPoints } from '../../../game/modes/speedcut';
import { prefersReducedMotion } from '../../../hooks/motion';
import { UNDOS_PER_ATTEMPT } from '../../../game/meta/undos';
import { awardChips } from './payout';
import type { LevelDef } from '../../../game/levels/levelTypes';
import type { Nav } from '../../App';
import { after, rewardCompletion, type GameSession } from '../../session';
import { formatClock, Hud, Overlay } from './TimedUi';

export type TimedKind = 'timeattack' | 'rush' | 'speedcut';

export const TIME_ATTACK_MS = 180_000;
export const RUSH_MS = 60_000;
export const RUSH_BONUS_MS = 5_000;
const SKIP_COST_MS: Record<TimedKind, number> = { timeattack: 10_000, rush: 5_000, speedcut: SPEED_SKIP_MS };
/** Length of the Speed Cut wipe (modes.css `.speed-wipe`): the target reveal starts after it. */
export const SPEED_WIPE_MS = 320;
/** Speed Cut target: shown in full for this long, then faded to SPEED_TARGET_ALPHA (never faded with relaxed timing). */
const SPEED_REVEAL_MS = 1000;
const SPEED_TARGET_ALPHA = 0.45;

export interface RunState {
  kind: TimedKind;
  relaxed: boolean;
  /** Time left (limited) or time played (relaxed), ms. */
  ms: number;
  round: number;
  solved: number;
  /** Speed Cut score (planks + at-par bonuses); equals `solved` in the other modes. */
  score: number;
  /** Speed Cut: planks solved in no more cuts than par. */
  atPar: number;
  /** Speed Cut: chips paid for this run (null until the time is up). */
  paid: number | null;
  /** The current puzzle is solved and the next one is on its way: Skip does nothing. */
  pending: boolean;
  streak: number;
  bestStreak: number;
  over: boolean;
  /** Second Chance (+15 s) was taken this run: once per run. */
  chanceUsed: boolean;
  newBest: boolean;
  best: number;
  /** Text for the screen-reader live region; only changes at milestones. */
  announcement: string;
}

const MILESTONES: Record<TimedKind, Set<number>> = { timeattack: new Set([120, 60, 30, 10]), rush: new Set([30, 10]), speedcut: new Set([45, 30, 15, 10]) };

export class TimedRun {
  private state: RunState;
  private listeners = new Set<() => void>();
  private timer = 0;
  private last = 0;
  private paused = true;
  private prepTimer = 0;
  private current: GameSession | null = null;
  private lastSecond = -1;
  private upcoming: { round: number; level: LevelDef } | null = null;
  private advanceTimer = 0;
  private readonly startBest: number;
  private counted = new Set<string>();
  private readonly baseSeed = (Math.random() * 0xffffffff) >>> 0;
  /** Stable per-run components for the game session. */
  readonly Hud = Hud(this);
  readonly Overlay = Overlay(this);

  readonly kind: TimedKind;
  private readonly nav: Nav;

  constructor(kind: TimedKind, nav: Nav, relaxed: boolean) {
    this.kind = kind;
    this.nav = nav;
    // Dev-only test hook: a short limit so e2e tests need not wait minutes.
    const override = import.meta.env.DEV ? (window as { __cutwiseLimitMs?: number }).__cutwiseLimitMs : undefined;
    const limitMs = override ?? (kind === 'rush' ? RUSH_MS : kind === 'speedcut' ? SPEED_MS : TIME_ATTACK_MS);
    const data = modesStore.get();
    const best = kind === 'rush' ? data.rushBest.solved : kind === 'speedcut' ? data.speedBest.score : data.timeAttackBest;
    this.startBest = best;
    this.state = { kind, relaxed, ms: relaxed ? 0 : limitMs, round: 0, solved: 0, score: 0, atPar: 0, paid: null, pending: false, streak: 0, bestStreak: 0, over: false, chanceUsed: false, newBest: false, best, announcement: '' };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  get = () => this.state;

  private set(patch: Partial<RunState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private levelFor(round: number): LevelDef {
    if (this.kind === 'speedcut') return speedCutLevel(this.baseSeed, round);
    const d = this.kind === 'rush' ? Math.min(6, 1 + round * 0.35) : Math.min(7, 1.5 + round * 0.5);
    return generatePuzzle(this.baseSeed + round * 7919, d, { oneCut: this.kind === 'rush', name: this.kind === 'rush' ? 'One cut' : 'Round', id: `${this.kind}-${this.baseSeed}-${round}` }).level;
  }

  /** Starts the next round's game. */
  startRound(level?: LevelDef) {
    const round = level ? this.state.round : this.state.round + 1;
    const lvl = level ?? (this.upcoming?.round === round ? this.upcoming.level : this.levelFor(round));
    this.upcoming = null;
    this.set({ round, pending: false });
    this.paused = false;
    this.last = performance.now();
    if (!this.timer) this.timer = window.setInterval(this.tick, 200);
    const speed = this.kind === 'speedcut';
    const session: GameSession = {
      // Speed Cut pays its own small chip amount at the end of the run, not per-puzzle rewards.
      mode: speed ? 'custom' : this.kind,
      hints: false,
      boosters: false,
      // 'custom' would mean unlimited undos: Speed Cut keeps the usual allowance.
      ...(speed && { undos: UNDOS_PER_ATTEMPT, announceSolve: false }),
      // Memory beat: with relaxed timing the target never fades (no time pressure, nothing to memorise against the clock).
      ...(speed && !this.state.relaxed && { targetReveal: { ms: SPEED_REVEAL_MS, alpha: SPEED_TARGET_ALPHA, delayMs: prefersReducedMotion() ? 0 : SPEED_WIPE_MS } }),
      complete: (engine) => this.onSolved(engine, lvl),
      next: { label: this.kind === 'rush' ? 'Next cut' : speed ? 'Next plank' : 'Next puzzle', run: () => this.startRound() },
      replay: () => this.startRound(lvl),
      exit: { label: speed ? 'Modes' : 'Commissions', run: () => this.exit() },
      // Rounds remount the game screen: only the latest session's end (leaving the mode) stops the run.
      onEnd: () => {
        if (this.current === session) this.dispose();
      },
      Hud: this.Hud,
      Overlay: this.Overlay,
    };
    this.current = session;
    this.nav.startGame({ level: lvl, label: `Round ${round}`, session });
    // Build the following puzzle off the critical path, while the player plays this one.
    window.clearTimeout(this.prepTimer);
    this.prepTimer = window.setTimeout(() => {
      if (!this.state.over && !this.upcoming) this.upcoming = { round: round + 1, level: this.levelFor(round + 1) };
    }, 600);
  }

  private onSolved(engine: GameEngine, level: LevelDef) {
    this.paused = true;
    const result = engine.result!;
    const s = this.state;
    const speedRun = this.kind === 'speedcut';
    // Clock left at the solve (before any Rush bonus): feeds the "close call" moment.
    const secondsLeft = s.relaxed ? undefined : s.ms / 1000;
    if (!s.over && !this.counted.has(level.id)) {
      this.counted.add(level.id);
      const solved = s.solved + 1;
      const streak = this.kind === 'rush' ? (result.cuts <= 1 ? s.streak + 1 : 0) : s.streak + 1;
      const patch: Partial<RunState> = { solved, score: s.score + 1, streak, bestStreak: Math.max(s.bestStreak, streak), pending: true };
      if (this.kind === 'speedcut') {
        const pts = speedPoints(result.cuts, level.parCuts);
        patch.score = s.score + pts;
        patch.atPar = s.atPar + (pts > 1 ? 1 : 0);
        patch.announcement = `Solved. ${patch.score} ${patch.score === 1 ? 'point' : 'points'}`;
      }
      if (this.kind === 'rush' && !s.relaxed) patch.ms = s.ms + RUSH_BONUS_MS;
      const score = patch.score!;
      if (!s.relaxed && score > s.best) {
        patch.best = score;
        patch.newBest = true;
      }
      this.set(patch);
      this.saveBest();
      if (speedRun) {
        // No sheet between planks: the next one slides in as soon as the solve has registered.
        window.clearTimeout(this.advanceTimer);
        this.advanceTimer = window.setTimeout(() => !this.state.over && this.current && this.startRound(), prefersReducedMotion() ? 120 : SPEED_ADVANCE_MS);
      }
    }
    if (speedRun) return { result, newBest: false, previousBest: 0, rewards: null };
    return after(rewardCompletion(engine, this.kind, level.id), (rewards) => ({ result, newBest: false, previousBest: 0, rewards, secondsLeft }));
  }

  private saveBest() {
    const s = this.state;
    if (s.relaxed) return;
    modesStore.update((d) =>
      this.kind === 'speedcut'
        ? d.speedBest.score >= s.score ? d : { ...d, speedBest: { score: s.score, solved: s.solved } }
        : this.kind === 'rush'
        ? { ...d, rushBest: { solved: Math.max(d.rushBest.solved, s.solved), streak: Math.max(d.rushBest.streak, s.bestStreak) } }
        : { ...d, timeAttackBest: Math.max(d.timeAttackBest, s.solved) },
    );
  }

  /** Give up on the current puzzle for a time penalty (free when relaxed). Ignored once it is solved (the next one is coming). */
  skip() {
    const s = this.state;
    if (s.over || this.paused) return;
    const patch: Partial<RunState> = { streak: 0 };
    if (!s.relaxed) patch.ms = Math.max(1, s.ms - SKIP_COST_MS[this.kind]);
    this.set(patch);
    this.startRound();
  }

  private blocked(): boolean {
    if (this.paused || document.hidden || !document.querySelector('main.game canvas')) return true;
    // Any open dialog (pause menu) stops the clock.
    return !!document.querySelector('.app [role="dialog"]');
  }

  private tick = () => {
    const now = performance.now();
    const dt = Math.min(1000, now - this.last);
    this.last = now;
    if (this.blocked() || this.state.over) return;
    const s = this.state;
    const ms = s.relaxed ? s.ms + dt : s.ms - dt;
    if (!s.relaxed && ms <= 0) return this.finish();
    const sec = s.relaxed ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
    if (sec === this.lastSecond) {
      s.ms = ms; // sub-second drift: no re-render
      return;
    }
    this.lastSecond = sec;
    if (!s.relaxed && sec <= 10) audio.play('countdown');
    this.set({ ms, announcement: !s.relaxed && MILESTONES[this.kind].has(sec) ? `${formatClock(ms)} left` : s.announcement });
  };

  /** Relaxed timing has no limit: the player ends the run here (same summary as time running out). */
  finishRelaxed() {
    if (this.state.relaxed && !this.state.over) this.finish();
  }

  private finish() {
    this.dispose();
    this.saveBest();
    const s = this.state;
    if (!s.relaxed) audio.play('fail');
    const ended = s.relaxed ? 'Run finished' : "Time's up";
    // A relaxed run keeps its time played on the clock.
    const ms = s.relaxed ? s.ms : 0;
    if (this.kind !== 'speedcut') return this.set({ ms, over: true, announcement: `${ended}. You solved ${s.solved}.` });
    // Chips are paid once, here; relaxed runs set no records and pay nothing.
    const chips = s.relaxed ? 0 : speedChips(s.solved, s.newBest && this.startBest > 0);
    const paid = awardChips(chips) ? chips : 0;
    this.set({ ms, over: true, paid, announcement: `${ended}. Score ${s.score}${paid ? `, ${paid} wood chips` : ''}.` });
  }

  /** Second Chance (not in Speed Cut: its 60 s is the whole point): after time ran out, add 15 s and carry on with the same puzzle. Once per run, never in relaxed timing. */
  secondChance() {
    const s = this.state;
    if (!s.over || s.chanceUsed || s.relaxed || this.kind === 'speedcut') return;
    this.last = performance.now();
    this.lastSecond = -1;
    this.paused = false;
    this.timer ||= window.setInterval(this.tick, 200);
    this.set({ over: false, chanceUsed: true, ms: SECOND_CHANCE_MS, announcement: 'Fifteen seconds added' });
  }

  /** Stops the clock and pending work (does not change screens). */
  dispose() {
    window.clearInterval(this.timer);
    window.clearTimeout(this.prepTimer);
    window.clearTimeout(this.advanceTimer);
    this.timer = 0;
  }

  exit() {
    this.dispose();
    this.saveBest();
    this.nav.modes();
  }

  /** Fresh run with the same mode. */
  again() {
    this.dispose();
    startTimed(this.kind, this.nav);
  }
}

export function startTimed(kind: TimedKind, nav: Nav) {
  new TimedRun(kind, nav, modesStore.get().relaxed).startRound();
}
