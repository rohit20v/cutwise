import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { ReplayPlayer, stepsFromSolution } from '../../src/game/engine/ReplayPlayer';
import { findPieceByPlankPoint, hitTestPieces, placeByAnchor, worldPolygon } from '../../src/game/engine/rules';
import { SOLUTION_TAP_RADIUS } from '../../src/game/engine/solutionRunner';
import { ALL_LEVELS, LEVELS, getLevel } from '../../src/game/levels/levelRegistry';
import type { LevelDef } from '../../src/game/levels/levelTypes';

/** Play the authored solution through the public engine API. */
function playSolution(level: LevelDef): GameEngine {
  const e = new GameEngine(level);
  for (const s of level.solution) {
    if (s.type === 'cut') e.tryCut(s.from, s.to);
    else if (s.type === 'jigsaw') e.tryJigsaw(s.path);
    else if (s.type === 'chisel') e.tryChisel(s.at, SOLUTION_TAP_RADIUS);
    else if (s.type === 'glue') e.tryGlue(hitTestPieces(e.pieces, s.a)!.id, hitTestPieces(e.pieces, s.b)!.id);
    else if (s.type === 'turn') for (let i = 0; i < (s.times ?? 1); i++) e.turnLathe();
    else if (s.type === 'lathe-cut') e.cutOnLathe();
    else if (s.type === 'wait') e.tick(s.seconds);
    else {
      const p = findPieceByPlankPoint(e.pieces, s.pick)!;
      e.commitTransform(p.id, placeByAnchor(s.rotate ?? 0, s.anchor, s.to, s.flip), 0, { snapRotation: false });
    }
  }
  return e;
}

const worlds = (e: GameEngine) => e.pieces.map((p) => ({ id: p.id, poly: worldPolygon(p) })).sort((a, b) => a.id.localeCompare(b.id));

describe('action log', () => {
  it('records cuts and placements and stays consistent with undo/redo/restart', () => {
    const level = getLevel('stack')!;
    const e = new GameEngine(level);
    const first = level.solution[0];
    if (first.type !== 'cut') throw new Error('expected cut');
    e.tryCut(first.from, first.to);
    expect(e.actionLog).toHaveLength(1);
    expect(e.actionLog[0].type).toBe('cut');
    e.tryCut([-50, -50], [-49, -50]); // rejected: not logged
    expect(e.actionLog).toHaveLength(1);
    e.undo();
    expect(e.actionLog).toHaveLength(0);
    e.redo();
    expect(e.actionLog).toHaveLength(1);
    e.restart();
    expect(e.actionLog).toHaveLength(0);
  });

  it('undo does not desync piece ids', () => {
    const level = getLevel('stack')!;
    const e = new GameEngine(level);
    const c = level.solution.find((s) => s.type === 'cut')!;
    if (c.type !== 'cut') return;
    e.tryCut(c.from, c.to);
    const ids = e.pieces.map((p) => p.id);
    e.undo();
    e.tryCut(c.from, c.to);
    expect(e.pieces.map((p) => p.id)).toEqual(ids);
  });

  for (const id of ['stack', 'fold']) {
    it(`replaying a recorded log in a fresh engine reproduces the result (${id})`, () => {
      const level = getLevel(id)!;
      const a = playSolution(level);
      expect(a.solved).toBe(true);
      const p = new ReplayPlayer(level, [...a.actionLog]);
      p.skip();
      expect(p.done).toBe(true);
      expect(p.engine.solved).toBe(true);
      expect(worlds(p.engine)).toEqual(worlds(a));
      // Real engine untouched by replay.
      expect(a.actionLog.length).toBeGreaterThan(0);
    });

    it(`animated replay matches skip (${id})`, () => {
      const level = getLevel(id)!;
      const a = playSolution(level);
      const p = new ReplayPlayer(level, [...a.actionLog]);
      for (let i = 0; i < 20000 && !p.done; i++) p.update(1 / 60);
      expect(p.done).toBe(true);
      expect(worlds(p.engine)).toEqual(worlds(a));
    });
  }
});

describe('stepsFromSolution', () => {
  const check = (levels: readonly LevelDef[]) => {
    for (const level of levels) {
      const p = new ReplayPlayer(level, stepsFromSolution(level), { reducedMotion: true });
      p.skip();
      expect(p.engine.solved, level.id).toBe(true);
      expect(p.engine.cuts, level.id).toBe(level.parCuts);
    }
  };
  it('solves every campaign level at par', () => check(LEVELS));
  it('solves every level (incl. log levels) at par', () => check(ALL_LEVELS));
  it('animated replay also solves', () => {
    const level = getLevel('stack')!;
    const p = new ReplayPlayer(level, stepsFromSolution(level));
    for (let i = 0; i < 20000 && !p.done; i++) p.update(1 / 30);
    expect(p.engine.solved).toBe(true);
  });
});
