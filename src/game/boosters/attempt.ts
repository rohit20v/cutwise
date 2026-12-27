/** Per-attempt booster state, kept outside React so the session (rewards) can read it at completion. Light: it is imported by the session in the main bundle. */
import type { GameEngine } from '../engine/GameEngine';
import { scoreLevel, type LevelResult } from '../engine/scoring';
import { mulberry32 } from '../util/prng';
import type { BoosterId } from './ids';

export interface Attempt {
  /** Seeds every random draw of the attempt (booster pick, crate). */
  seed: number;
  /** Booster used on this attempt (one per attempt). */
  used: BoosterId | null;
  /** Par Shield was used and, once it saved a star, was spent. */
  shield: boolean;
  golden: boolean;
  crateOpened: boolean;
  /** Streak Keeper outcome, so watching a replay (which unmounts the sheet) never offers or charges it again. */
  streak: 'kept' | 'declined' | null;
}

const attempts = new WeakMap<GameEngine, Attempt>();

/** The attempt record of an engine (one engine = one GameScreen mount = one attempt, across Restart). */
export function attemptOf(engine: GameEngine): Attempt {
  let a = attempts.get(engine);
  if (!a) attempts.set(engine, (a = { seed: (Math.random() * 0xffffffff) >>> 0, used: null, shield: false, golden: false, crateOpened: false, streak: null }));
  return a;
}

/** Deterministic random source for one draw kind of an attempt. */
export const attemptRng = (a: Attempt, salt: number): (() => number) => mulberry32(a.seed ^ salt);

export const CRATE_SALT = 0x9e3779b9;
export const BOOST_SALT = 0x85ebca6b;

/** Par Shield: exactly one cut over par counts as par (three stars). */
export const shieldSaves = (cuts: number, parCuts: number): boolean => cuts === parCuts + 1;

export interface BoostSummary {
  golden: boolean;
  /** null = no Par Shield; 'saved' = it covered a cut over par; 'idle' = it was not needed. */
  shield: 'saved' | 'idle' | null;
}

/** The result as paid out: Par Shield turns exactly one cut over par into a par result (stars and score of par). */
export function settle(engine: GameEngine): { result: LevelResult; boost: BoostSummary } {
  const a = attemptOf(engine);
  const raw = engine.result!;
  let result = raw;
  let shield: BoostSummary['shield'] = a.shield ? 'idle' : null;
  if (a.shield && shieldSaves(raw.cuts, raw.parCuts)) {
    const at = scoreLevel(engine.validate(), raw.parCuts, raw.parCuts, raw.plankArea);
    if (at) {
      result = { ...at, cuts: raw.cuts };
      shield = 'saved';
    }
  }
  return { result, boost: { golden: a.golden, shield } };
}
