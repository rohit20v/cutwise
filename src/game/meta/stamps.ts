/**
 * Master Craftsman stamps: one optional, hidden extra goal per level (on top of stars), assigned
 * deterministically from the level itself. Only goals the level's authored solution already meets
 * are ever offered (see tests/stamps), and goals a mechanic makes trivial are left out.
 * Pure: no persistence (state.ts keeps the earned ids, rewards.ts pays them).
 */
import type { LevelDef } from '../levels/levelTypes';
import { runSolution } from '../engine/solutionRunner';
import { plankArea } from '../engine/rules';
import { scoreLevel } from '../engine/scoring';

export type StampKind = 'no-rotate' | 'no-undo' | 'no-hints' | 'zero-waste' | 'perfect' | 'fast';

export interface Stamp {
  kind: StampKind;
  /** Player-facing goal, e.g. "No rotations". */
  goal: string;
  /** `perfect`: cuts in a row; `fast`: seconds. Otherwise 0. */
  n: number;
}

/** What the attempt did (from engine stats and the result). */
export interface StampAttempt {
  rotations: number;
  undos: number;
  hintsUsed: number;
  wastePct: number;
  maxCombo: number;
  seconds: number;
}

/** Wood chips and XP paid once, the first time a level's stamp is earned. */
export const STAMP_CHIPS = 10;
export const STAMP_XP = 10;

const GOALS: Record<Exclude<StampKind, 'perfect' | 'fast'>, string> = {
  'no-rotate': 'No rotations',
  'no-undo': 'No undo',
  'no-hints': 'No hints',
  'zero-waste': 'Zero waste',
};

const make = (kind: StampKind, n = 0): Stamp => ({
  kind,
  n,
  goal: kind === 'perfect' ? `${n} perfect cuts in a row` : kind === 'fast' ? `Under ${n} seconds` : GOALS[kind],
});

/** FNV-1a: a stable spread of level ids over the candidate list. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** Seconds allowed for `fast`: room for every authored step plus thinking time that grows with difficulty. */
export const fastSeconds = (level: LevelDef): number => round5(20 + 10 * level.solution.length + 4 * level.difficulty);

const cache = new Map<string, Stamp>();

/** The level's stamp goal. Cheap after the first call per level. */
export function stampFor(level: LevelDef): Stamp {
  const hit = cache.get(level.id);
  if (hit) return hit;
  const steps = level.solution;
  const moves = steps.flatMap((s) => (s.type === 'move' ? [s] : []));
  const strokes = steps.filter((s) => s.type === 'cut').length;
  const timed = !level.conveyor; // belt waits run on real time
  const plain = !level.lathe && !level.mirror && !level.conveyor && !level.warp; // strokes land where drawn
  const pool: Stamp[] = [];
  // Specific goals first (listed twice so they come up more than the generic ones).
  const specific: Stamp[] = [];
  // Hands can turn wood here and the solution never does.
  if (!level.warp && !level.lathe && moves.length > 0 && moves.every((m) => !m.rotate || m.rotate % 360 === 0)) specific.push(make('no-rotate'));
  if (plain && strokes >= 2 && steps.every((s) => s.type === 'cut' || s.type === 'move')) specific.push(make('perfect', Math.min(strokes, 5)));
  const run = runSolution(level);
  if (run.report.solved && scoreLevel(run.report, run.cuts, level.parCuts, plankArea(level))?.wastePct === 0) specific.push(make('zero-waste'));
  pool.push(...specific, ...specific);
  if (timed) pool.push(make('fast', fastSeconds(level)));
  pool.push(make('no-undo'));
  if (level.difficulty >= 3) pool.push(make('no-hints'));
  const stamp = pool[hash(level.id) % pool.length];
  cache.set(level.id, stamp);
  return stamp;
}

/** Did this attempt meet the goal? (The level being solved is the caller's precondition.) */
export function stampMet(stamp: Stamp, a: StampAttempt): boolean {
  switch (stamp.kind) {
    case 'no-rotate':
      return a.rotations === 0;
    case 'no-undo':
      return a.undos === 0;
    case 'no-hints':
      return a.hintsUsed === 0;
    case 'zero-waste':
      return a.wastePct === 0;
    case 'perfect':
      return a.maxCombo >= stamp.n;
    case 'fast':
      return a.seconds < stamp.n;
  }
}
