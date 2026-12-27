import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { ReplayPlayer, stepsFromSolution } from '../../src/game/engine/ReplayPlayer';
import {
  createInitialPieces,
  findPieceByPlankPoint,
  grainAligned,
  hitTestPieces,
  placeByAnchor,
  plankArea,
  snapJigsawPath,
  worldPolygon,
} from '../../src/game/engine/rules';
import { runSolution, SOLUTION_TAP_RADIUS, solutionCutChords } from '../../src/game/engine/solutionRunner';
import { availableTools } from '../../src/game/engine/tools';
import { regionsArea, unionAll } from '../../src/game/geometry/boolean';
import { area } from '../../src/game/geometry/polygon';
import type { Point } from '../../src/game/geometry/types';
import { getLevel, LEVELS, WORKSHOP_LEVELS } from '../../src/game/levels/levelRegistry';
import type { LevelDef, SolutionStep } from '../../src/game/levels/levelTypes';

const level = (id: string) => getLevel(id)!;
const step = <T extends SolutionStep['type']>(l: LevelDef, type: T) =>
  l.solution.find((s): s is Extract<SolutionStep, { type: T }> => s.type === type)!;
const totalArea = (e: GameEngine) => e.pieces.reduce((s, p) => s + area(p.shape), 0);

/** Play a level's authored solution through the public engine API. */
function play(l: LevelDef, steps = l.solution): GameEngine {
  const e = new GameEngine(l);
  for (const s of steps) {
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

describe('tools', () => {
  it('base tools everywhere, extra tools where the level allows them', () => {
    expect(availableTools(LEVELS[0])).toEqual(['saw', 'move']);
    expect(availableTools(level('w-wave'))).toEqual(['saw', 'move', 'jigsaw']);
  });
});

describe('jigsaw', () => {
  const wave = level('w-wave');
  const path = step(wave, 'jigsaw').path;

  it('is one cut, undoable and logged', () => {
    const e = new GameEngine(wave);
    const res = e.tryJigsaw(path);
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(1);
    expect(e.pieces).toHaveLength(2);
    expect(totalArea(e)).toBeCloseTo(24, 9);
    expect(e.actionLog).toEqual([{ type: 'jigsaw', path, extension: undefined }]);
    e.undo();
    expect(e.cuts).toBe(0);
    expect(e.pieces).toHaveLength(1);
    e.redo();
    expect(e.pieces).toHaveLength(2);
  });

  it('must cross the piece; rejected paths are not logged', () => {
    const e = new GameEngine(wave);
    const res = e.tryJigsaw([[6, 14], [7, 15], [6, 17]]); // starts inside
    expect(res).toEqual({ ok: false, reason: 'not-across' });
    expect(e.tryJigsaw([[0.5, 1], [1, 2], [0.5, 3]])).toEqual({ ok: false, reason: 'missed' });
    expect(e.tryJigsaw([[4, 12], [4, 17], [8, 17], [8, 14], [1, 14]])).toEqual({ ok: false, reason: 'self-intersecting' });
    expect(e.actionLog).toHaveLength(0);
    expect(e.getSummary().message?.text).toBe('That path crosses itself');
  });

  it('long paths are simplified to at most 24 points', () => {
    const e = new GameEngine(wave);
    const wiggle: Point[] = Array.from({ length: 200 }, (_, i) => [3 + Math.sin(i / 8) * 0.6, 12.5 + i * 0.02]);
    e.tryJigsaw(wiggle);
    const logged = e.actionLog[0];
    expect(logged.type).toBe('jigsaw');
    if (logged.type === 'jigsaw') expect(logged.path.length).toBeLessThanOrEqual(24);
  });

  it('snaps the entry and exit onto grid marks and trims the path to the piece', () => {
    const pieces = createInitialPieces(wave);
    const snapped = snapJigsawPath(pieces, [[5.55, 12.6], [6.75, 13.75], [5.25, 15.25], [6.35, 16.4]], 0.3);
    expect(snapped[0]).toEqual([6, 13]);
    expect(snapped[snapped.length - 1]).toEqual([6, 16]);
    expect(snapped).toHaveLength(4);
  });

  it('a jigsaw solution counts toward perfect cuts', () => {
    const e = new GameEngine(wave);
    const events: boolean[] = [];
    e.onEvent((ev) => ev.type === 'cut' && events.push(ev.perfect));
    e.tryJigsaw(path);
    expect(events).toEqual([true]);
    expect(solutionCutChords(wave)[0]).toHaveLength(3);
  });
});

describe('chisel', () => {
  const tenon = level('w-tenon');

  it('cuts a notch: one cut, the chip becomes an offcut, material conserved, undoable', () => {
    const e = new GameEngine(tenon);
    const res = e.tryChisel([4.25, 13], 0.2);
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(1);
    expect(e.pieces.map((p) => area(p.shape)).sort((a, b) => a - b)).toEqual([0.25, 7.75]);
    expect(totalArea(e)).toBeCloseTo(8, 9);
    expect(e.actionLog).toEqual([{ type: 'chisel', at: [4.25, 13], radius: 0.2 }]);
    e.undo();
    expect(e.pieces).toHaveLength(1);
  });

  it('works on moved and rotated pieces (tap in world space)', () => {
    const e = new GameEngine(tenon);
    const p = e.pieces[0];
    e.commitTransform(p.id, placeByAnchor(90, [4, 13], [8, 2]), 0, { snapRotation: false });
    // Plank top edge now runs down x = 8; plank corner (4,13) sits at (8,2).
    expect(e.tryChisel([8, 2.25], 0.2).ok).toBe(true);
    expect(e.pieces.some((q) => Math.abs(area(q.shape) - 0.25) < 1e-9)).toBe(true);
  });

  it('rejects taps away from an edge', () => {
    const e = new GameEngine(tenon);
    expect(e.tryChisel([6, 14], 0.2)).toEqual({ ok: false, reason: 'no-edge' });
    expect(e.tryChisel([1, 1], 0.2)).toEqual({ ok: false, reason: 'missed' });
    expect(e.cuts).toBe(0);
  });
});

describe('glue', () => {
  const board = level('w-long-board');

  it('joins touching pieces at no cut cost, undoable and logged', () => {
    const e = new GameEngine(board);
    expect(e.pieces.map((p) => p.id)).toEqual(['p0', 'p1']);
    const res = e.tryGlue('p0', 'p1');
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(0);
    expect(e.pieces).toHaveLength(1);
    expect(e.pieces[0].id).toBe('p2');
    expect(area(e.pieces[0].shape)).toBeCloseTo(16, 9);
    expect(e.actionLog).toEqual([{ type: 'glue', a: 'p0', b: 'p1' }]);
    // One stroke through the glued board is one cut (two cuts without glue).
    e.tryCut([1, 14], [11, 14]);
    expect(e.cuts).toBe(1);
    e.undo();
    e.undo();
    expect(e.pieces.map((p) => p.id)).toEqual(['p0', 'p1']);
    expect(e.tryCut([1, 14], [11, 14]).ok && e.cuts).toBe(2);
  });

  it('maps a differently placed (rotated, flipped) piece into the first piece’s frame', () => {
    const l: LevelDef = { ...board, flippable: true };
    const e = new GameEngine(l);
    // Turn p1 upright and stand it against p0's right end: p1 occupies x 6..8, y 11..15.
    e.commitTransform('p1', placeByAnchor(90, [6, 15], [6, 11]), 0, { snapRotation: false });
    e.flipPiece('p1');
    const before = regionsArea(unionAll(e.pieces.map((p) => worldPolygon(p))));
    const res = e.tryGlue('p0', 'p1');
    expect(res.ok).toBe(true);
    const merged = e.pieces[0];
    expect(merged.transform).toEqual(createInitialPieces(l)[0].transform);
    expect(area(worldPolygon(merged))).toBeCloseTo(before, 9);
    expect(area(merged.shape)).toBeCloseTo(16, 9);
  });

  it('refuses pieces that only touch at a corner or not at all', () => {
    const e = new GameEngine(board);
    e.commitTransform('p1', placeByAnchor(0, [6, 13], [6, 15]), 0, { snapRotation: false });
    expect(e.tryGlue('p0', 'p1')).toEqual({ ok: false, reason: 'not-touching' });
    expect(e.tryGlue('p0', 'p0')).toEqual({ ok: false, reason: 'same-piece' });
    expect(e.actionLog).toHaveLength(1); // only the placement
  });
});

describe('flip', () => {
  it('is refused on one-sided levels', () => {
    const e = new GameEngine(LEVELS[0]);
    const before = e.pieces[0].transform;
    e.flipPiece('p0');
    expect(e.pieces[0].transform).toBe(before);
    expect(e.actionLog).toHaveLength(0);
    expect(e.getSummary().message?.text).toBe('These boards are finished on one side only');
  });

  it('mirrors left↔right about the centroid, is undoable and logged as a placement', () => {
    const l = level('w-mirror-image');
    const e = new GameEngine(l);
    const w0 = worldPolygon(e.pieces[0]);
    e.flipPiece('p0');
    const t = e.pieces[0].transform;
    expect(t.flip).toBe(true);
    expect(e.actionLog).toEqual([{ type: 'place', pieceId: 'p0', transform: t }]);
    const w1 = worldPolygon(e.pieces[0]);
    const xs = (w: Point[]) => w.map((p) => p[0]).sort((a, b) => a - b);
    // Bounding box unchanged, shape mirrored (a right-leaning parallelogram now leans left).
    expect(xs(w1)[0]).toBeCloseTo(xs(w0)[0], 9);
    expect(xs(w1)[3]).toBeCloseTo(xs(w0)[3], 9);
    expect(w1.some((p) => Math.abs(p[0] - 10) < 1e-9 && Math.abs(p[1] - 13) < 1e-9)).toBe(true);
    e.flipPiece('p0');
    expect(worldPolygon(e.pieces[0])).toEqual(w0);
    expect('flip' in e.pieces[0].transform).toBe(false);
    e.undo();
    expect(e.pieces[0].transform.flip).toBe(true);
  });

  it('classic levels never produce a flip flag', () => {
    for (const l of LEVELS.slice(0, 5)) for (const p of runSolution(l).pieces) expect('flip' in p.transform).toBe(false);
  });
});

describe('grain', () => {
  it('rotation check', () => {
    expect(grainAligned(0, 'horizontal')).toBe(true);
    expect(grainAligned(180, 'horizontal')).toBe(true);
    expect(grainAligned(90, 'horizontal')).toBe(false);
    expect(grainAligned(270, 'vertical')).toBe(true);
    expect(grainAligned(45, 'vertical')).toBe(false);
  });

  it('boards lying the wrong way fill the outline but fail with a clear message', () => {
    const l = level('w-floorboards');
    const flat: SolutionStep[] = [
      ...l.solution.filter((s) => s.type === 'cut'),
      { type: 'move', pick: [3, 14.5], anchor: [1.5, 14], to: [4.5, 3] },
      { type: 'move', pick: [6, 14.5], anchor: [4.5, 14], to: [4.5, 4] },
      { type: 'move', pick: [9, 14.5], anchor: [7.5, 14], to: [4.5, 5] },
    ];
    const run = runSolution({ ...l, solution: flat });
    expect(run.report.missingArea + run.report.extraArea).toBeLessThan(1e-6);
    expect(run.report.issues).toEqual(['grain']);
    const e = play(l, flat);
    expect(e.solved).toBe(false);
    e.check();
    expect(e.getSummary().message?.text).toBe('Grain runs the wrong way');
  });
});

describe('knots', () => {
  it('pieces carry the knots they contain', () => {
    const l = level('w-knotty-pine');
    expect(createInitialPieces(l)[0].knots).toHaveLength(2);
    const e = play(l, l.solution.filter((s) => s.type === 'cut'));
    const counts = e.pieces.map((p) => p.knots?.length ?? 0).sort();
    expect(counts).toEqual([0, 1, 1]);
  });

  it('a knot inside the outline fails validation with a clear message', () => {
    const l = level('w-knotty-pine');
    const knotty: SolutionStep[] = [
      { type: 'cut', from: [5, 12.5], to: [5, 15.5] },
      { type: 'move', pick: [2, 14], anchor: [1, 13], to: [4, 3] },
    ];
    expect(runSolution({ ...l, solution: knotty }).report.issues).toEqual(['knot']);
    const e = play(l, knotty);
    e.check();
    expect(e.getSummary().message?.text).toBe('A knot is showing in the finished piece');
  });
});

describe('multiple planks', () => {
  it('one piece per plank, own material, ids continue after the planks', () => {
    const l = level('w-gable');
    const e = new GameEngine(l);
    expect(e.pieces.map((p) => [p.id, p.material])).toEqual([
      ['p0', 'walnut'],
      ['p1', 'oak'],
    ]);
    expect(e.plankArea).toBe(24);
    expect(plankArea(l)).toBe(24);
    const s = step(l, 'cut');
    e.tryCut(s.from, s.to);
    expect(e.pieces.map((p) => p.id).sort()).toEqual(['p1', 'p2', 'p3']);
    e.restart();
    expect(e.pieces.map((p) => p.id)).toEqual(['p0', 'p1']);
  });
});

describe('workshop replays', () => {
  for (const l of WORKSHOP_LEVELS) {
    it(`${l.id}: the solution, its recorded log and the animated replay all solve at par`, () => {
      const e = play(l);
      expect(e.solved).toBe(true);
      expect(e.cuts).toBe(l.parCuts);
      const fromLog = new ReplayPlayer(l, [...e.actionLog]);
      fromLog.skip();
      expect(worlds(fromLog.engine)).toEqual(worlds(e));
      const animated = new ReplayPlayer(l, stepsFromSolution(l));
      for (let i = 0; i < 20000 && !animated.done; i++) animated.update(1 / 30);
      expect(animated.engine.solved).toBe(true);
      expect(animated.engine.cuts).toBe(l.parCuts);
    });
  }

  it('the jigsaw replay draws the path progressively', () => {
    const l = level('w-puzzle-piece');
    const p = new ReplayPlayer(l, stepsFromSolution(l));
    const lengths: number[] = [];
    for (let i = 0; i < 200 && !p.done; i++) {
      p.update(1 / 30);
      const path = p.engine.cutPreview?.path;
      if (path) lengths.push(path.length);
    }
    expect(lengths.length).toBeGreaterThan(3);
    expect(Math.max(...lengths)).toBeGreaterThan(Math.min(...lengths));
    for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1]);
  });
});
