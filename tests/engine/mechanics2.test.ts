import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/game/engine/GameEngine';
import { ReplayPlayer, stepsFromSolution } from '../../src/game/engine/ReplayPlayer';
import {
  advanceBelt,
  BELT_MARGIN,
  createInitialPieces,
  findPieceByPlankPoint,
  latheAngle,
  notchArea,
  placeByAnchor,
  sawCut,
  validateLevel,
  worldCentroid,
  worldPolygon,
  type Piece,
} from '../../src/game/engine/rules';
import { runSolution, solutionCuts } from '../../src/game/engine/solutionRunner';
import { intersect, regionsArea, toPC } from '../../src/game/geometry/boolean';
import { area, dist } from '../../src/game/geometry/polygon';
import { getLevel } from '../../src/game/levels/levelRegistry';
import { BOARD, type LevelDef } from '../../src/game/levels/levelTypes';
import { logPolygon, logVertex } from '../../src/game/levels/logShapes';
import type { Point } from '../../src/game/geometry/types';

const level = (id: string) => getLevel(id)!;
const ids = (n: number) => {
  let i = n;
  return () => `p${i++}`;
};
const worlds = (pieces: readonly Piece[]) => pieces.map((p) => ({ id: p.id, poly: worldPolygon(p) })).sort((a, b) => a.id.localeCompare(b.id));
const overlap = (a: Piece, b: Piece) => regionsArea(intersect(toPC(worldPolygon(a)), toPC(worldPolygon(b))));

describe('intro levels (chapters 8–13)', () => {
  it.each(['c8-squaring', 'c9-gable', 'c10-t-square', 'c11-gang-saw', 'c12-spring-back', 'c13-drawer-front'])('%s solves at par, also by replay', (id) => {
    const l = level(id);
    const run = runSolution(l);
    expect(run.errors).toEqual([]);
    expect(run.cuts).toBe(l.parCuts);
    expect(run.report.solved).toBe(true);
    const p = new ReplayPlayer(l, stepsFromSolution(l));
    for (let i = 0; i < 40000 && !p.done; i++) p.update(1 / 30);
    expect(p.engine.solved).toBe(true);
    expect(p.engine.cuts).toBe(l.parCuts);
  });
});

describe('lathe', () => {
  const l = level('c8-squaring');
  const lathe = l.lathe!;

  it('mounts the main plank and refuses freehand saw strokes on it', () => {
    const e = new GameEngine(l);
    expect(e.pieces[0].mounted).toBe(true);
    const res = e.tryCut([2, 12.5], [10, 12.5]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('on-lathe');
    expect(e.cuts).toBe(0);
  });

  it('turns everything mounted about the centre, undoably, without cutting', () => {
    const e = new GameEngine(l);
    expect(e.turnLathe()).toBe(true);
    expect(latheAngle(e.pieces)).toBe(90);
    expect(dist(worldCentroid(e.pieces[0]), lathe.centre)).toBeLessThan(1e-9);
    expect(e.cuts).toBe(0);
    e.undo();
    expect(latheAngle(e.pieces)).toBe(0);
  });

  it('an offset line shaves a facet; the offcut falls clear of the stock and off the lathe', () => {
    const e = new GameEngine(l);
    const res = e.cutOnLathe();
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(1);
    const stock = e.pieces.find((p) => p.mounted)!;
    const cap = e.pieces.find((p) => !p.mounted)!;
    expect(e.pieces[e.pieces.length - 1]).toBe(stock); // stock stays on top
    const reach = Math.max(...worldPolygon(stock).map((v) => dist(v, lathe.centre)));
    // Every offcut vertex sits outside the stock's swing, so turning never sweeps over it.
    for (const v of worldPolygon(cap)) expect(dist(v, lathe.centre)).toBeGreaterThan(reach);
    // Turning moves only the stock.
    const capBefore = worldPolygon(cap);
    e.turnLathe();
    expect(worldPolygon(e.getPiece(cap.id)!)).toEqual(capBefore);
  });

  it('a line through the centre keeps both halves mounted; moving a piece takes it off', () => {
    const through: LevelDef = { ...l, lathe: { ...lathe, saw: [[[2.5, 12.5], [9.5, 12.5]]] } };
    const e = new GameEngine(through);
    e.cutOnLathe();
    expect(e.pieces.filter((p) => p.mounted)).toHaveLength(2);
    e.turnLathe();
    e.cutOnLathe(); // both halves split: two cuts, four wedges, all on the spindle
    expect(e.cuts).toBe(3);
    expect(e.pieces.filter((p) => p.mounted)).toHaveLength(4);
    const w = e.pieces[0];
    e.commitTransform(w.id, { ...w.transform, tx: w.transform.tx, ty: w.transform.ty - 6 }, 0);
    expect(e.getPiece(w.id)!.mounted).toBeUndefined();
    expect(e.pieces.filter((p) => p.mounted)).toHaveLength(3);
  });

  it('Cut with nothing mounted is refused; Turn too', () => {
    const e = new GameEngine(l);
    const s = e.pieces[0];
    e.commitTransform(s.id, { ...s.transform, ty: -8 }, 0);
    const res = e.cutOnLathe();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('lathe-empty');
    expect(e.turnLathe()).toBe(false);
  });

  it('logs turns and lathe cuts so a replay of the log reproduces the board', () => {
    const e = new GameEngine(l);
    e.cutOnLathe();
    e.turnLathe();
    e.cutOnLathe();
    expect(e.actionLog.map((a) => a.type)).toEqual(['lathe-cut', 'turn', 'lathe-cut']);
    const p = new ReplayPlayer(l, [...e.actionLog]);
    p.skip();
    expect(worlds(p.engine.pieces)).toEqual(worlds(e.pieces));
  });

  it('a fixed line exactly through rim vertices still cuts cleanly after 45°/60°/120° turns (no authoring inset)', () => {
    const cases: [string, number, number, [number, number][]][] = [
      ['c8-plaque', 3, 45, [[15, 18], [3, 6]]],
      ['c8-pennant', 3, 120, [[20, 4]]],
      ['c8-bolt', 3, 60, [[16, 20], [4, 8]]],
      ['c8-boss', 2.5, 60, [[16, 20], [4, 8]]],
    ];
    const through = (a: Point, b: Point): [Point, Point] => {
      const dx = (b[0] - a[0]) * 0.6;
      const dy = (b[1] - a[1]) * 0.6;
      return [[a[0] - dx, a[1] - dy], [b[0] + dx, b[1] + dy]];
    };
    for (const [id, r, step, pairs] of cases) {
      const base = level(id);
      const c = base.lathe!.centre;
      const v = (k: number) => logVertex(c[0], c[1], r, k);
      const exact: LevelDef = { ...base, plank: { ...base.plank, shape: logPolygon(c[0], c[1], r) }, lathe: { centre: c, step, saw: pairs.map(([a, b]) => through(v(a), v(b))) } };
      const total = area(logPolygon(c[0], c[1], r)) + (base.extraPlanks ?? []).reduce((s, p) => s + area(p.shape), 0);
      const bad: string[] = [];
      const walk = (seq: string) => {
        if (seq.length >= 5) return;
        for (const op of ['T', 'C']) {
          const s = seq + op;
          const e = new GameEngine(exact);
          let last: ReturnType<GameEngine['cutOnLathe']> | boolean = true;
          for (const ch of s) last = ch === 'T' ? e.turnLathe() : e.cutOnLathe();
          if (typeof last === 'object' && !last.ok && last.reason !== 'missed') bad.push(`${id} ${s}: ${last.reason}`);
          const sum = e.pieces.reduce((q, p) => q + area(p.shape), 0);
          if (Math.abs(sum - total) > 1e-8) bad.push(`${id} ${s}: wood drift ${sum - total}`);
          walk(s);
        }
      };
      walk('');
      expect(bad).toEqual([]);
    }
  });

  it('hints show the lathe cuts in plank frame, one step per cut', () => {
    const e = new GameEngine(l);
    expect(e.maxHintStep).toBe(5);
    e.nextHint();
    e.nextHint();
    e.nextHint();
    const [first, second] = e.hintLines;
    expect(first[0][1]).toBeCloseTo(10.5, 9); // first facet: the top, as authored
    expect(second[0][0]).toBeCloseTo(4, 9); // after a quarter turn the saw meets the stock's left side
    expect(second[1][0]).toBeCloseTo(4, 9);
  });
});

describe('mirror', () => {
  const l = level('c9-gable');

  it('applies every stroke again reflected; each split counts', () => {
    const e = new GameEngine(l);
    const s = e.pieces[0];
    e.commitTransform(s.id, { ...s.transform, tx: -1 }, 0);
    const res = e.tryCut([1.5, 14.5], [4.5, 11.5]);
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(2);
    expect(e.pieces).toHaveLength(3);
    expect(e.actionLog.filter((a) => a.type === 'cut')).toHaveLength(1);
  });

  it('a stroke that is its own reflection cuts once; a reflection alone can make the cut', () => {
    const pieces = createInitialPieces(l);
    const self = sawCut(l, pieces, [1, 14], [11, 14], ids(1)); // symmetric about x = 6: its own reflection
    expect(self.ok && self.cuts).toBe(1);
    const reflected = sawCut(l, pieces, [0.5, 13], [2.5, 13], ids(1)); // misses; its reflection crosses nothing either
    expect(reflected.ok).toBe(false);
    const viaMirror = sawCut(l, pieces, [1.5, 11.5], [1.5, 16.5], ids(1)); // x = 1.5 misses the board, x = 10.5 cuts it
    expect(viaMirror.ok && viaMirror.cuts).toBe(1);
  });

  it('a reflection only cuts what it fully crosses', () => {
    const pieces = createInitialPieces(l); // board at x 3..11, off-centre
    const res = sawCut(l, pieces, [2.8, 14.2], [5.2, 11.8], ids(1));
    expect(res.ok && res.cuts).toBe(1); // reflection (9.2,14.2)→(6.8,11.8) stops inside the board
  });
});

describe('conveyor', () => {
  const l = level('c11-gang-saw');

  it('belt pieces drift with their lane; raw pieces plus beltDelta match the caught-up pieces', () => {
    const e = new GameEngine(l);
    e.tick(1.25);
    const raw = e.rawPieces.map((p) => p.transform.tx + e.beltDelta(p));
    const settled = e.pieces.map((p) => p.transform.tx);
    expect(raw).toEqual(settled);
    expect(settled).toEqual([1.25, -1.25]);
  });

  it('wraps a board once its anchor passes the margin, and only then', () => {
    const pieces = createInitialPieces(l); // board A's anchor starts at x = 3, moving right at 1/s
    const span = BOARD.width + 2 * BELT_MARGIN;
    const before = advanceBelt(pieces, l.conveyor!, BOARD.width + BELT_MARGIN - 3 - 0.5)[0];
    const after = advanceBelt(pieces, l.conveyor!, BOARD.width + BELT_MARGIN - 3 + 0.5)[0];
    expect(before.transform.tx).toBeCloseTo(BOARD.width + BELT_MARGIN - 3.5, 9);
    expect(after.transform.tx).toBeCloseTo(BOARD.width + BELT_MARGIN - 2.5 - span, 9);
  });

  it('gang saw: one stroke splitting two belt boards counts one cut; misaligned it splits only what it crosses', () => {
    const e = new GameEngine(l);
    e.tick(3);
    expect(e.tryCut([6, 10.5], [6, 16.5]).ok).toBe(true);
    expect(e.cuts).toBe(1);
    expect(e.pieces).toHaveLength(4);
    const f = new GameEngine(l);
    f.tryCut([3, 10.5], [3, 16.5]);
    expect(f.pieces).toHaveLength(3);
  });

  it('records the belt time as waits so the replayed log lines up', () => {
    const e = new GameEngine(l);
    e.tick(1);
    e.tick(2);
    e.tryCut([6, 10.5], [6, 16.5]);
    expect(e.actionLog[0]).toEqual({ type: 'wait', seconds: 3 });
    const p = new ReplayPlayer(l, [...e.actionLog]);
    for (let i = 0; i < 20000 && !p.done; i++) p.update(1 / 60);
    expect(worlds(p.engine.pieces)).toEqual(worlds(e.pieces));
  });

  it('undo keeps the belt running: restored pieces are where the belt has carried them', () => {
    const e = new GameEngine(l);
    e.tick(3);
    e.tryCut([6, 10.5], [6, 16.5]);
    e.tick(2);
    e.undo();
    const fresh = new GameEngine(l);
    fresh.tick(5);
    expect(worlds(e.pieces)).toEqual(worlds(fresh.pieces));
    e.restart();
    expect(e.beltTime).toBe(0);
    expect(worlds(e.pieces)).toEqual(worlds(new GameEngine(l).pieces));
  });

  it('putting a piece down takes it off the belt for good (selecting alone does not)', () => {
    const e = new GameEngine(l);
    e.setTool('move');
    e.select('p0');
    expect(e.getPiece('p0')!.belt).toBeDefined();
    const t = e.getPiece('p0')!.transform;
    e.commitTransform('p0', { ...t, ty: t.ty - 4 }, 0);
    expect(e.getPiece('p0')!.belt).toBeUndefined();
    const x = e.getPiece('p0')!.transform.tx;
    e.tick(2);
    expect(e.getPiece('p0')!.transform.tx).toBe(x);
    expect(e.getPiece('p1')!.transform.tx).toBe(-2);
  });

  it('tapping (selecting) a belt board neither takes it off the belt nor breaks replay or undo', () => {
    const e = new GameEngine(l);
    e.tick(1);
    e.setTool('move');
    e.select('p0'); // tap, no drag
    e.select(null);
    expect(e.getPiece('p0')!.belt).toBeDefined();
    expect(e.actionLog).toEqual([]);
    e.tick(2);
    const res = e.tryCut([6, 10.5], [6, 16.5]);
    expect(res.ok).toBe(true);
    expect(e.cuts).toBe(1);
    expect(e.pieces).toHaveLength(4); // the tapped board rode on and was gang-cut with the other
    const p = new ReplayPlayer(l, [...e.actionLog]);
    p.skip();
    expect(p.engine.cuts).toBe(e.cuts);
    expect(worlds(p.engine.pieces)).toEqual(worlds(e.pieces));
    // Undo goes back to both boards riding the belt (nothing unrecorded to lose).
    e.undo();
    const fresh = new GameEngine(l);
    fresh.tick(3);
    expect(worlds(e.pieces)).toEqual(worlds(fresh.pieces));
  });

  it('dragging a belt board: the preview follows the pointer, the drop takes it off the belt and is logged', () => {
    const e = new GameEngine(l);
    e.setTool('move');
    e.tick(1);
    e.select('p0');
    const start = e.getPiece('p0')!.transform;
    const drag = { ...start, tx: start.tx + 1, ty: start.ty - 5 };
    e.setPreview('p0', drag);
    e.tick(1); // the belt keeps running under the held piece
    expect(e.displayTransform(e.getPiece('p0')!)).toEqual(drag);
    e.commitTransform('p0', drag, 0);
    const placedPiece = e.getPiece('p0')!;
    expect(placedPiece.belt).toBeUndefined();
    expect(placedPiece.transform).toEqual(drag);
    expect(e.actionLog.map((a) => a.type)).toEqual(['wait', 'place']);
    const p = new ReplayPlayer(l, [...e.actionLog]);
    p.skip();
    expect(worlds(p.engine.pieces)).toEqual(worlds(e.pieces));
  });

  it('stops when solved', () => {
    const e = new GameEngine(l);
    e.tick(3);
    e.tryCut([6, 10.5], [6, 16.5]);
    for (const s of l.solution) if (s.type === 'move') e.commitTransform(findPieceByPlankPoint(e.pieces, s.pick)!.id, placeByAnchor(0, s.anchor, s.to), 0);
    expect(e.solved).toBe(true);
    e.tick(1);
    expect(e.beltTime).toBe(3);
  });
});

describe('warped wood', () => {
  const l = level('c12-spring-back');

  it('an equal-area split springs the same part whichever way the stroke is drawn (upper part stays)', () => {
    const tie: LevelDef = { ...l, plank: { shape: [[2, 2], [8, 2], [8, 4], [2, 4]], material: 'pine' }, extraPlanks: undefined };
    const outcome = (a: [number, number], b: [number, number]) => {
      const res = sawCut(tie, createInitialPieces(tie), a, b, ids(1));
      if (!res.ok) throw new Error(res.reason);
      const moved = res.pieces.find((p) => res.sprung.some((s) => s.id === p.id))!;
      const stayed = res.pieces.find((p) => !res.sprung.some((s) => s.id === p.id))!;
      return { moved: worldPolygon(moved), stayed: worldPolygon(stayed) };
    };
    const lr = outcome([1, 3], [9, 3]);
    const rl = outcome([9, 3], [1, 3]);
    expect(lr.stayed).toEqual(rl.stayed);
    expect(Math.max(...lr.stayed.map((v) => v[1]))).toBeCloseTo(3, 9); // the top half (lower y) stayed
    // Same tie across a vertical stroke: the left half stays, both directions.
    const ud = outcome([5, 1], [5, 5]);
    const du = outcome([5, 5], [5, 1]);
    expect(ud.stayed).toEqual(du.stayed);
    expect(Math.max(...ud.stayed.map((v) => v[0]))).toBeCloseTo(5, 9);
  });

  it('the largest part stays; the smaller springs by the angle and lands clear of it', () => {
    const e = new GameEngine(l);
    const res = e.tryCut([8, 11.5], [8, 15.5]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.sprung).toHaveLength(1);
    const [held, sprung] = [e.pieces.find((p) => area(p.shape) > 10)!, e.pieces.find((p) => area(p.shape) < 10)!];
    expect(held.transform).toEqual({ rot: 0, tx: 0, ty: 0 });
    expect(sprung.transform.rot).toBe(90);
    expect(overlap(held, sprung)).toBeLessThan(1e-9);
    e.undo();
    expect(e.pieces).toHaveLength(1);
  });

  it('hands cannot turn warped wood: rotate is refused and placements keep the rotation', () => {
    const e = new GameEngine(l);
    e.rotatePiece('p0', 90, 0);
    expect(e.getPiece('p0')!.transform.rot).toBe(0);
    e.commitTransform('p0', placeByAnchor(90, [6, 13.5], [6, 8]), 0);
    expect(e.getPiece('p0')!.transform.rot).toBe(0);
    expect(worldCentroid(e.getPiece('p0')!)).toEqual([6, 8]);
  });

  it('the solution runner refuses a move that turns a piece by hand', () => {
    const bad: LevelDef = { ...l, solution: [{ type: 'move', pick: [6, 13.5], rotate: 90, anchor: [6, 13.5], to: [6, 8] }] };
    expect(runSolution(bad).errors[0]).toMatch(/turns a warped piece/);
  });
});

describe('dovetail notch', () => {
  const l = level('c13-drawer-front');

  it('cuts a trapezoid socket, wider at depth, whose offcut is the matching tail', () => {
    const e = new GameEngine(l);
    expect(e.tryChisel([5.25, 13], 0.2).ok).toBe(true);
    const tail = e.pieces.find((p) => area(p.shape) < 1)!;
    expect(area(tail.shape)).toBeCloseTo(notchArea(l), 9);
    expect(notchArea(l)).toBeCloseTo(0.3125, 9);
    const ys = (y: number) => tail.shape.filter((p) => Math.abs(p[1] - y) < 1e-9).map((p) => p[0]).sort((a, b) => a - b);
    expect(ys(13)).toEqual([5, 5.5]);
    expect(ys(13.5)).toEqual([4.875, 5.625]);
  });

  it('a skipped socket fails validation (tolerance below half a socket)', () => {
    const skip = runSolution({ ...l, solution: l.solution.filter((s, i) => i !== 1 && !(s.type === 'move' && s.rotate === 270)) });
    expect(skip.report.solved).toBe(false);
  });

  it('chisel sides are recorded as the perfect-cut lines', () => {
    expect(solutionCuts(l).map((c) => c.chords.length)).toEqual([3, 3]);
  });
});

describe('assisted cutting on traced levels', () => {
  it('saws along the revealed hint on a warped board, through the sprung piece', () => {
    const l = level('c12-spring-back');
    const e = new GameEngine(l);
    e.nextHint();
    e.nextHint();
    e.sawAlongHint();
    e.nextHint();
    e.sawAlongHint();
    expect(e.cuts).toBe(2);
    const run = runSolution({ ...l, solution: l.solution.slice(0, 2) });
    expect(worlds(e.pieces)).toEqual(worlds(run.pieces));
    expect(validateLevel(l, e.pieces).solved).toBe(false); // still needs arranging
  });

  it('on a lathe level presses Cut when the stock lines up with the hint, and explains Turn + Cut when it does not', () => {
    const l = level('c8-squaring');
    const e = new GameEngine(l);
    const events: string[] = [];
    e.onEvent((ev) => events.push(ev.type === 'cut-rejected' ? `rejected:${ev.reason}` : ev.type));
    e.nextHint();
    e.nextHint();
    const first = e.sawAlongHint();
    expect(first?.ok).toBe(true);
    expect(e.cuts).toBe(1);
    expect(e.actionLog.map((a) => a.type)).toEqual(['lathe-cut']);
    e.nextHint(); // the second facet: the solution turns the stock first
    const refused = e.sawAlongHint();
    expect(refused).toEqual({ ok: false, reason: 'lathe-align' });
    expect(events).toContain('rejected:lathe-align');
    expect(e.cuts).toBe(1);
    e.turnLathe();
    expect(e.sawAlongHint()?.ok).toBe(true);
    expect(e.cuts).toBe(2);
    expect(worlds(e.pieces)).toEqual(worlds(runSolution({ ...l, solution: l.solution.slice(0, 3) }).pieces));
  });

  it('saws along the hint after the belt has moved, as one gang stroke', () => {
    const l = level('c11-gang-saw');
    const e = new GameEngine(l);
    e.tick(3);
    e.nextHint();
    e.nextHint();
    e.sawAlongHint();
    expect(e.cuts).toBe(1);
    expect(worlds(e.pieces)).toEqual(worlds(runSolution({ ...l, solution: l.solution.slice(0, 2) }).pieces));
  });
});
