import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { findPieceByPlankPoint, placeByAnchor } from '../../src/game/engine/rules';
import { runSolution } from '../../src/game/engine/solutionRunner';
import { addPoint, movePoint, rectLayer, removePoint, toLevelDef, type CustomLevel, type Layer } from '../../src/game/editor/model';
import { interiorPoint, logToSolution, verifyPlaytest } from '../../src/game/editor/solution';
import { sanitizeLevels, STORAGE_KEY } from '../../src/game/editor/storage';
import { validateDraft } from '../../src/game/editor/validate';
import { pointStrictlyInside } from '../../src/game/geometry/polygon';
import type { Point } from '../../src/game/geometry/types';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import type { LevelDef } from '../../src/game/levels/levelTypes';

const closed = (pts: Point[]): Layer => ({ pts, closed: true });
const rect = (x0: number, y0: number, x1: number, y1: number) => rectLayer([x0, y0], [x1, y1])!;

describe('layer operations', () => {
  it('closes on the first vertex, inserts on edges, refuses to go below 3 corners', () => {
    let l: Layer = { pts: [], closed: false };
    for (const p of [[2, 2], [6, 2], [6, 5]] as Point[]) l = addPoint(l, p).layer;
    expect(addPoint(l, [2, 2]).note).toBe('closed');
    l = addPoint(l, [2, 2]).layer;
    expect(l.closed).toBe(true);
    const ins = addPoint(l, [4, 2]);
    expect(ins.note).toBe('inserted');
    expect(ins.layer.pts).toHaveLength(4);
    expect(removePoint(l, 0)).toBeNull();
    expect(removePoint(ins.layer, 1)?.pts).toHaveLength(3);
    expect(movePoint(l, 1, [7, 2]).pts[1]).toEqual([7, 2]);
  });

  it('builds a rectangle from two corners in either order and rejects flat ones', () => {
    expect(rectLayer([6, 4], [2, 2])?.pts).toEqual([[2, 2], [6, 2], [6, 4], [2, 4]]);
    expect(rectLayer([2, 2], [6, 2])).toBeNull();
  });
});

describe('validation', () => {
  const plank = closed(rect(3, 12, 9, 14).pts);
  const target = closed(rect(4.5, 3, 7.5, 5).pts);
  it('accepts a 6x2 plank with a 3x2 target', () => expect(validateDraft(plank, target)).toEqual([]));
  it('asks for open shapes to be closed', () => {
    expect(validateDraft({ pts: [[1, 1], [3, 1]], closed: false }, target)[0].text).toMatch(/not closed/);
    expect(validateDraft({ pts: [], closed: false }, target)[0].text).toMatch(/Draw the plank/);
  });
  it('rejects a bow-tie (self-intersection)', () => {
    const bow = closed([[1, 1], [5, 5], [5, 1], [1, 5]]);
    expect(validateDraft(bow, target).some((i) => /crosses itself/.test(i.text))).toBe(true);
  });
  it('rejects folded-back spikes and duplicate corners', () => {
    expect(validateDraft(closed([[1, 10], [5, 10], [3, 10], [3, 14]]), target).some((i) => /folds back/.test(i.text))).toBe(true);
    expect(validateDraft(closed([[1, 10], [1, 10], [5, 10], [5, 14]]), target).some((i) => /same spot|shorter/.test(i.text))).toBe(true);
  });
  it('requires plank area >= target area and no overlap', () => {
    expect(validateDraft(closed(rect(3, 12, 4, 14).pts), target).some((i) => /smaller than the target/.test(i.text))).toBe(true);
    expect(validateDraft(closed(rect(3, 3, 9, 6).pts), target).some((i) => /overlap/.test(i.text))).toBe(true);
  });
  it('rejects tiny shapes', () => {
    expect(validateDraft(closed(rect(3, 12, 4, 12.5).pts), closed(rect(1, 1, 1.5, 1.5).pts)).length).toBeGreaterThan(0);
  });
});

describe('interiorPoint', () => {
  it('is strictly inside concave polygons whose centroid is outside', () => {
    const u: Point[] = [[0, 0], [6, 0], [6, 6], [4, 6], [4, 1], [2, 1], [2, 6], [0, 6]];
    const p = interiorPoint(u);
    expect(pointStrictlyInside(p, u)).toBe(true);
  });
});

/** Play a level's authored solution through the public engine API (what a human author would do). */
function play(level: LevelDef): GameEngine {
  const e = new GameEngine(level);
  for (const s of level.solution) {
    if (s.type === 'cut') e.tryCut(s.from, s.to);
    else if (s.type === 'move') {
      const p = findPieceByPlankPoint(e.pieces, s.pick)!;
      e.commitTransform(p.id, placeByAnchor(s.rotate ?? 0, s.anchor, s.to), 0, { snapRotation: false });
    }
  }
  return e;
}

describe('action log -> solution', () => {
  const plain = LEVELS.filter((l) => l.solution.every((s) => s.type === 'cut' || (s.type === 'move' && !s.flip)));

  it('has campaign fixtures to convert', () => expect(plain.length).toBeGreaterThan(20));

  it.each(plain.slice(0, 40).map((l) => [l.id, l] as const))('verifies a replayed solution of %s at par', (_id, level) => {
    // Blank the authored solution/par, as a playtest level has none.
    const draft: LevelDef = { ...level, solution: [], parCuts: 1 };
    const e = play(level);
    expect(e.solved).toBe(true);
    const v = verifyPlaytest(draft, e.actionLog);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.parCuts).toBe(e.cuts);
    const run = runSolution({ ...draft, solution: v.solution, parCuts: v.parCuts });
    expect(run.errors).toEqual([]);
    expect(run.report.solved).toBe(true);
    expect(run.cuts).toBe(e.cuts);
  });

  it('refuses logs that cannot be replayed', () => {
    const level = plain[0];
    expect(logToSolution(level, [{ type: 'place', pieceId: 'nope', transform: { rot: 0, tx: 0, ty: 0 } }])).toBeNull();
    expect(logToSolution(level, [{ type: 'cut', a: [0, 0], b: [0.1, 0] }])).toBeNull();
  });

  it('does not verify an unsolved playtest', () => {
    const level = toLevelDef({ id: 'x', name: 'x', material: 'oak', plank: rect(3, 12, 9, 14).pts, target: rect(4.5, 3, 7.5, 5).pts, parCuts: 1, solution: [] });
    const e = new GameEngine(level);
    e.tryCut([6, 11], [6, 15]);
    expect(verifyPlaytest(level, e.actionLog).ok).toBe(false);
  });

  it('verifies the 6x2 plank / 3x2 target example', () => {
    const level = toLevelDef({ id: 'x', name: 'x', material: 'oak', plank: rect(3, 12, 9, 14).pts, target: rect(4.5, 3, 7.5, 5).pts, parCuts: 1, solution: [] });
    const e = new GameEngine(level);
    e.tryCut([6, 11], [6, 15]);
    const left = e.pieces.find((p) => p.shape.every((q) => q[0] <= 6))!;
    e.commitTransform(left.id, { rot: 0, tx: 1.5, ty: -9 }, 0, { snapRotation: false });
    expect(e.solved).toBe(true);
    const v = verifyPlaytest(level, e.actionLog);
    expect(v).toMatchObject({ ok: true, parCuts: 1 });
  });
});

describe('storage sanitiser', () => {
  const good: CustomLevel = {
    id: 'abc123',
    name: 'Mine',
    material: 'pine',
    plank: rect(3, 12, 9, 14).pts,
    target: rect(4.5, 3, 7.5, 5).pts,
    verified: false,
    parCuts: 0,
    solution: [],
    best: 0,
    updated: 1,
  };
  const wrap = (levels: unknown[]) => ({ v: 1, levels });

  it('keeps a good level and drops garbage', () => {
    expect(sanitizeLevels(wrap([good]))).toEqual([good]);
    for (const bad of [null, 'x', 5, [], {}, { v: 2, levels: [good] }, { v: 1, levels: 'no' }]) expect(sanitizeLevels(bad)).toEqual([]);
  });

  it('rejects bad polygons: NaN, off-board, off-grid, too many vertices, self-crossing, too few', () => {
    const bad = [
      { ...good, plank: [[0, 0], [NaN, 0], [1, 1]] },
      { ...good, plank: [[0, 0], [13, 0], [13, 5]] },
      { ...good, plank: [[0, 0], [4.3, 0], [4, 4]] },
      { ...good, plank: Array.from({ length: 65 }, (_, i) => [i % 12, Math.floor(i / 12)]) },
      { ...good, plank: [[1, 1], [5, 5], [5, 1], [1, 5]] },
      { ...good, target: [[1, 1], [2, 2]] },
      { ...good, id: '../x' },
      { ...good, id: 7 },
    ];
    for (const b of bad) expect(sanitizeLevels(wrap([b]))).toEqual([]);
  });

  it('caps the count, dedupes ids, trims names and defaults the material', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ ...good, id: `id${i}` }));
    expect(sanitizeLevels(wrap(many))).toHaveLength(50);
    expect(sanitizeLevels(wrap([good, good]))).toHaveLength(1);
    const [l] = sanitizeLevels(wrap([{ ...good, name: `  <b>${'x'.repeat(100)}\n`, material: 'gold' }]));
    expect(l.name.length).toBeLessThanOrEqual(32);
    expect(l.name).not.toMatch(/[<>\n]/);
    expect(l.material).toBe('oak');
  });

  it('does not believe "verified" without a solution, and ignores prototype pollution', () => {
    expect(sanitizeLevels(wrap([{ ...good, verified: true }]))[0].verified).toBe(false);
    const polluted = JSON.parse('{"v":1,"levels":[{"__proto__":{"x":1},"id":"p1","plank":[[3,12],[9,12],[9,14],[3,14]],"target":[[1,1],[4,1],[4,3],[1,3]],"constructor":{"prototype":{"y":1}}}]}');
    const out = sanitizeLevels(polluted);
    expect(out).toHaveLength(1);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(Object.keys(out[0]).sort()).toEqual(['best', 'id', 'material', 'name', 'parCuts', 'plank', 'solution', 'target', 'updated', 'verified']);
  });

  it('keeps a verified level with a solution and bounds its steps', () => {
    const v: CustomLevel = {
      ...good,
      verified: true,
      parCuts: 1,
      solution: [
        { type: 'cut', from: [6, 11], to: [6, 15] },
        { type: 'move', pick: [4.5, 13], rotate: 0, anchor: [4.5, 13], to: [6, 4] },
      ],
    };
    expect(sanitizeLevels(wrap([v]))[0].verified).toBe(true);
    const evil = { ...v, solution: [{ type: 'cut', from: [1e9, 0], to: [1, 1] }] };
    expect(sanitizeLevels(wrap([evil]))[0].verified).toBe(false);
  });

  it('uses its own key', () => expect(STORAGE_KEY).toBe('cutwise.custom.v1'));
});
