import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { ReplayPlayer, stepsFromSolution } from '../../src/game/engine/ReplayPlayer';
import { ALL_LEVELS, getLevel } from '../../src/game/levels/levelRegistry';
import { fastSeconds, stampFor, stampMet, type Stamp, type StampAttempt } from '../../src/game/meta/stamps';

/** Plays the authored solution the way the ghost replay does (public engine API, no undo, no hints). */
function solve(id: string): GameEngine {
  const level = getLevel(id)!;
  const player = new ReplayPlayer(level, stepsFromSolution(level), { reducedMotion: true });
  for (let i = 0; i < 20_000 && !player.done; i++) player.update(0.5);
  return player.engine;
}

const attemptOf = (e: GameEngine): StampAttempt => ({
  rotations: e.stats.rotations,
  undos: e.stats.undos,
  hintsUsed: e.stats.hintsUsed,
  wastePct: e.result!.wastePct,
  maxCombo: e.stats.maxCombo,
  seconds: 1,
});

describe('stamp goals', () => {
  it('are deterministic', () => {
    for (const l of ALL_LEVELS) expect(stampFor(l)).toEqual(stampFor(l));
  });

  it('every assigned goal is met by the authored solution', () => {
    const failures: string[] = [];
    for (const l of ALL_LEVELS) {
      const stamp = stampFor(l);
      const e = solve(l.id);
      if (!e.solved || !stampMet(stamp, attemptOf(e))) failures.push(`${l.id}: ${stamp.goal}`);
    }
    expect(failures).toEqual([]);
  });

  it('skips goals a mechanic makes trivial or unfair', () => {
    for (const l of ALL_LEVELS) {
      const { kind } = stampFor(l);
      if (l.warp || l.lathe) expect(kind, l.id).not.toBe('no-rotate');
      if (l.warp || l.lathe || l.mirror || l.conveyor) expect(kind, l.id).not.toBe('perfect');
      if (l.conveyor) expect(kind, l.id).not.toBe('fast');
    }
  });

  it('never offers an under-par goal and gives every level a goal', () => {
    for (const l of ALL_LEVELS) expect(stampFor(l).goal, l.id).toMatch(/^(No rotations|No undo|No hints|Zero waste|\d perfect cuts in a row|Under \d+ seconds)$/);
  });

  it('mixes goal kinds across the campaign', () => {
    expect(new Set(ALL_LEVELS.map((l) => stampFor(l).kind)).size).toBeGreaterThanOrEqual(5);
  });

  it('gives time goals room for every authored step', () => {
    for (const l of ALL_LEVELS) expect(fastSeconds(l), l.id).toBeGreaterThanOrEqual(10 * l.solution.length);
  });
});

describe('stampMet', () => {
  const base: StampAttempt = { rotations: 0, undos: 0, hintsUsed: 0, wastePct: 0, maxCombo: 0, seconds: 10 };
  const s = (kind: Stamp['kind'], n = 0): Stamp => ({ kind, n, goal: '' });

  it('judges each goal on its own counter', () => {
    expect(stampMet(s('no-rotate'), base)).toBe(true);
    expect(stampMet(s('no-rotate'), { ...base, rotations: 1 })).toBe(false);
    expect(stampMet(s('no-undo'), { ...base, undos: 1 })).toBe(false);
    expect(stampMet(s('no-hints'), { ...base, hintsUsed: 1 })).toBe(false);
    expect(stampMet(s('zero-waste'), { ...base, wastePct: 0.01 })).toBe(false);
    expect(stampMet(s('perfect', 3), { ...base, maxCombo: 2 })).toBe(false);
    expect(stampMet(s('perfect', 3), { ...base, maxCombo: 3 })).toBe(true);
    expect(stampMet(s('fast', 10), base)).toBe(false);
    expect(stampMet(s('fast', 11), base)).toBe(true);
  });
});

describe('engine counters for stamps', () => {
  it('count hand turns and undos, and restart clears them', () => {
    const level = ALL_LEVELS.find((l) => l.solution.some((st) => st.type === 'move' && st.rotate))!;
    const e = new GameEngine(level);
    const cut = level.solution.find((st) => st.type === 'cut');
    if (cut?.type !== 'cut') throw new Error('expected a cut step');
    e.tryCut(cut.from, cut.to);
    e.undo();
    expect(e.stats.undos).toBe(1);
    e.undo(); // nothing left to take back
    expect(e.stats.undos).toBe(1);
    e.tryCut(cut.from, cut.to);
    const id = e.pieces[0].id;
    e.rotatePiece(id, 90, 0);
    expect(e.stats.rotations).toBe(1);
    e.restart();
    expect(e.stats.rotations).toBe(0);
    expect(e.stats.undos).toBe(0);
  });
});
