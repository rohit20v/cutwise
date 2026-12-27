import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 11 · Conveyor Line: untouched boards ride a moving belt. Campaign slots 101–110; the last
 * level is the boss `c11-boss`.
 *
 * Levels 102+ are built with a small "workbench": it tracks every belt piece in its own (plank) frame,
 * applies each timed saw stroke the way the engine does (the stroke, shifted back by the lane's
 * travel, splits each piece it crosses), and returns the solution steps plus the placed pieces, so
 * the target is exactly what the steps produce. Pieces are picked up (and so stop) as soon as they
 * are final, so a player never has to chase a board off the edge. Planks sit in the lower half of
 * the bench, targets in the upper half.
 */

type Lane = { y: [number, number]; speed: number };
interface Bit {
  poly: Polygon;
  lane: number;
  board: number;
  off: boolean;
}

const centre = (poly: Polygon): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];
/** The top-left vertex: lowest y, then lowest x. */
const topLeft = (poly: Polygon): Point => poly.reduce((b, p) => (p[1] < b[1] - 1e-9 || (Math.abs(p[1] - b[1]) < 1e-9 && p[0] < b[0]) ? p : b));

/** Keeps the part of a convex polygon with side(p) × sign ≥ 0. */
function clip(poly: Polygon, a: Point, b: Point, sign: 1 | -1): Polygon {
  const side = (p: Point) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  const out: Polygon = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const k = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
    }
  });
  return out;
}

class Workbench {
  bits: Bit[];
  steps: SolutionStep[] = [];
  placed: Polygon[] = [];
  time = 0;
  cuts = 0;
  private lanes: Lane[];
  constructor(lanes: Lane[], boards: { shape: Polygon; lane: number }[]) {
    this.lanes = lanes;
    this.bits = boards.map((b, board) => ({ poly: b.shape, lane: b.lane, board, off: false }));
  }
  wait(seconds: number) {
    this.time += seconds;
    this.steps.push({ type: 'wait', seconds });
  }
  /** A saw stroke in world coordinates, applied now to every belt piece it splits (a gang saw counts once). */
  cut(from: Point, to: Point) {
    const next: Bit[] = [];
    let any = false;
    for (const bit of this.bits) {
      if (bit.off) {
        next.push(bit);
        continue;
      }
      const dx = -this.lanes[bit.lane].speed * this.time;
      const a: Point = [from[0] + dx, from[1]];
      const b: Point = [to[0] + dx, to[1]];
      const left = clip(bit.poly, a, b, 1);
      const right = clip(bit.poly, a, b, -1);
      const area = (p: Polygon) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2;
      if (left.length < 3 || right.length < 3 || area(left) < 0.04 || area(right) < 0.04) {
        next.push(bit);
        continue;
      }
      any = true;
      next.push({ ...bit, poly: left }, { ...bit, poly: right });
    }
    if (!any) throw new Error('stroke splits nothing');
    this.bits = next;
    this.cuts++;
    this.steps.push({ type: 'cut', from, to });
  }
  /** The k-th piece (left to right in its plank frame) cut from board `board`. */
  piece(board: number, k: number): Bit {
    const mine = this.bits.filter((b) => b.board === board).sort((p, q) => centre(p.poly)[0] - centre(q.poly)[0]);
    return mine[k];
  }
  /** Picks the piece up and sets it down (top-left corner at `to`, turned `rot`°). */
  put(board: number, k: number, to: Point, rot = 0) {
    const bit = this.piece(board, k);
    if (bit.off) throw new Error('piece placed twice');
    const anchor = topLeft(bit.poly);
    this.steps.push({ type: 'move', pick: centre(bit.poly), anchor, to, ...(rot ? { rotate: rot } : {}) });
    this.placed.push(transformPolygon(placeByAnchor(rot, anchor, to), bit.poly));
    bit.off = true;
  }
}

interface Spec {
  id: string;
  name: string;
  difficulty: number;
  objective: string;
  hint: string;
  lanes: Lane[];
  boards: Polygon[];
  grain?: 'vertical';
  script: (w: Workbench) => void;
}

function build(spec: Spec): LevelDef {
  const boards = spec.boards.map((shape) => {
    const cy = shape.reduce((s, p) => s + p[1], 0) / shape.length;
    return { shape, lane: spec.lanes.findIndex((l) => cy >= l.y[0] && cy <= l.y[1]) };
  });
  const w = new Workbench(spec.lanes, boards);
  spec.script(w);
  if (w.bits.some((b) => !b.off)) throw new Error(`${spec.id}: unplaced pieces`);
  return {
    id: spec.id,
    name: spec.name,
    difficulty: spec.difficulty,
    objective: spec.objective,
    hint: spec.hint,
    plank: { shape: spec.boards[0], material: 'pine' },
    extraPlanks: spec.boards.slice(1).map((shape) => ({ shape, material: 'pine' as const })),
    conveyor: { lanes: spec.lanes },
    ...(spec.grain ? { grain: spec.grain } : {}),
    target: w.placed,
    parCuts: w.cuts,
    solution: w.steps,
  };
}

export const chapter11Levels: LevelDef[] = [
  /* 101 · Gang Saw: the lanes run opposite ways at 1 unit/s; after 3 s both boards' middles sit at
     x = 6 and one stroke halves both, for one cut. */
  {
    id: 'c11-gang-saw',
    name: 'Gang Saw',
    difficulty: 6,
    objective: 'Halve both boards with a single cut.',
    hint: 'One stroke across the belt counts as one cut, however many boards it splits. Wait until the two boards line up, then saw straight down through both.',
    plank: { shape: [[1, 11.5], [5, 11.5], [5, 12.5], [1, 12.5]], material: 'pine' },
    extraPlanks: [{ shape: [[7, 14.5], [11, 14.5], [11, 15.5], [7, 15.5]], material: 'pine' }],
    conveyor: {
      lanes: [
        { y: [11, 13], speed: 1 },
        { y: [14, 16], speed: -1 },
      ],
    },
    target: [[[4, 2], [6, 2], [6, 3], [7, 3], [7, 4], [8, 4], [8, 5], [9, 5], [9, 6], [7, 6], [7, 5], [6, 5], [6, 4], [5, 4], [5, 3], [4, 3]]],
    parCuts: 1,
    solution: [
      { type: 'wait', seconds: 3 },
      { type: 'cut', from: [6, 10.5], to: [6, 16.5] },
      { type: 'move', pick: [2, 12], anchor: [1, 11.5], to: [4, 2] },
      { type: 'move', pick: [4, 12], anchor: [3, 11.5], to: [5, 3] },
      { type: 'move', pick: [8, 15], anchor: [7, 14.5], to: [6, 4] },
      { type: 'move', pick: [10, 15], anchor: [9, 14.5], to: [7, 5] },
    ],
  },
  build({
    id: 'c11-speed-match',
    name: 'Speed Match',
    difficulty: 6.5,
    objective: 'Cut both boards once, each in a different place.',
    hint: 'The lower board crawls at half speed, so a straight stroke lands further along it than on the upper one. Wait until one cut gives you a short end on the top board and a long end on the bottom board.',
    lanes: [
      { y: [11, 13], speed: 1 },
      { y: [14, 16], speed: 0.5 },
    ],
    boards: [rect(1, 11.5, 4, 1), rect(1, 14.5, 4, 1)],
    script: (w) => {
      w.wait(4);
      w.cut([6, 10.5], [6, 16.5]);
      w.put(0, 0, [4, 2]);
      w.put(1, 1, [6, 2]);
      w.put(0, 1, [4, 3]);
      w.put(1, 0, [4, 4]);
    },
  }),
  build({
    id: 'c11-counter-flow',
    name: 'Counter Flow',
    difficulty: 7,
    objective: 'Turn both boards into six pieces with only two cuts.',
    hint: 'The belts run opposite ways, so the boards slide past each other. Line them up for the first stroke, then wait a little longer for the second.',
    lanes: [
      { y: [11, 13], speed: 1 },
      { y: [14, 16], speed: -1 },
    ],
    boards: [rect(1, 11.5, 6, 1), rect(5, 14.5, 6, 1)],
    script: (w) => {
      w.wait(1.5);
      w.cut([4.5, 10.5], [4.5, 16.5]);
      w.wait(0.5);
      w.cut([7, 10.5], [7, 16.5]);
      w.put(1, 0, [6, 2]);
      w.put(1, 1, [5, 3]);
      w.put(0, 0, [5.5, 4]);
      w.put(0, 1, [5.5, 5]);
      w.put(0, 2, [5.5, 6]);
      w.put(1, 2, [5.5, 7]);
    },
  }),
  build({
    id: 'c11-three-lanes',
    name: 'Three Lanes',
    difficulty: 7.5,
    objective: 'Saw all three boards at once and build the lantern.',
    hint: 'Three belts, three speeds. One straight stroke can cross every board at its own spot if you pick the moment. The two long pieces are the bars; stand the short ones up as posts.',
    lanes: [
      { y: [10, 12], speed: 1 },
      { y: [12, 14], speed: -0.5 },
      { y: [14, 16], speed: 0.5 },
    ],
    boards: [rect(1, 10.5, 6, 1), rect(5, 12.5, 6, 1), rect(3, 14.5, 6, 1)],
    script: (w) => {
      w.wait(2);
      w.cut([6, 9.5], [6, 16.5]);
      w.put(1, 1, [4, 2]);
      w.put(2, 1, [4, 5]);
      w.put(1, 0, [5, 3], 90);
      w.put(2, 0, [8, 3], 90);
      w.put(0, 0, [6, 6], 90);
      w.put(0, 1, [7, 6], 90);
    },
  }),
  build({
    id: 'c11-pagoda',
    name: 'Pagoda',
    difficulty: 8,
    objective: 'Build the pagoda using just two cuts.',
    hint: 'Saw all three boards together first. Then let the pieces keep riding until two more of them line up for the second stroke. Pick up the pieces you are finished with so they stop.',
    lanes: [
      { y: [10, 12], speed: 1 },
      { y: [12, 14], speed: -1 },
      { y: [14, 16], speed: 0.5 },
    ],
    boards: [rect(1, 10.5, 6, 1), rect(5, 12.5, 6, 1), rect(3, 14.5, 6, 1)],
    script: (w) => {
      w.wait(2);
      w.cut([6, 9.5], [6, 16.5]);
      w.put(1, 0, [5, 4]);
      w.wait(2);
      w.cut([9, 9.5], [9, 16.5]);
      w.put(0, 1, [6, 2]);
      w.put(2, 0, [5.5, 3]);
      w.put(0, 0, [5, 5]);
      w.put(1, 1, [5, 6]);
      w.put(0, 2, [4, 7]);
      w.put(2, 1, [6, 7]);
      w.put(2, 2, [8, 7]);
    },
  }),
  build({
    id: 'c11-slant-stroke',
    name: 'Slant Stroke',
    difficulty: 8,
    objective: 'Make the T with one slanted cut through both boards.',
    hint: 'A slanted stroke cuts each board at a different spot, and the slanted ends of the two boards fit each other. Join the left piece of one board to the right piece of the other.',
    lanes: [
      { y: [11, 13], speed: 1 },
      { y: [14, 16], speed: -1 },
    ],
    boards: [rect(1, 11.5, 6, 1), rect(5, 14.5, 6, 1)],
    script: (w) => {
      w.wait(2);
      w.cut([3, 10.5], [9, 16.5]);
      w.put(1, 0, [1.5, 2]);
      w.put(0, 1, [5.5, 2]);
      w.put(0, 0, [5, 3]);
      w.put(1, 1, [6, 3]);
    },
  }),
  build({
    id: 'c11-skyline',
    name: 'Skyline',
    difficulty: 8.5,
    objective: 'Stand the pickets up for the skyline, grain running up and down.',
    hint: 'Two cuts, both boards at once. Every picket must stand upright, or the grain runs the wrong way.',
    lanes: [
      { y: [11, 13], speed: 1 },
      { y: [14, 16], speed: -1 },
    ],
    boards: [rect(1, 11.5, 6, 1), rect(5, 14.5, 6, 1)],
    grain: 'vertical',
    script: (w) => {
      w.wait(1.5);
      w.cut([4.5, 10.5], [4.5, 16.5]);
      w.wait(0.5);
      w.cut([7, 10.5], [7, 16.5]);
      w.put(1, 0, [4, 8], 90);
      w.put(0, 0, [5, 7], 90);
      w.put(0, 1, [6, 7], 90);
      w.put(1, 1, [7, 6], 90);
      w.put(0, 2, [8, 7], 90);
      w.put(1, 2, [9, 7], 90);
    },
  }),
  build({
    id: 'c11-brick-run',
    name: 'Brick Run',
    difficulty: 8.5,
    objective: 'Lay the three courses of the wall in just three cuts.',
    hint: 'Each stroke should cut as many boards as it can. Take a piece off the belt as soon as it is the right size; it stops there, and later strokes leave it alone.',
    lanes: [
      { y: [10, 12], speed: 1 },
      { y: [12, 14], speed: -1 },
      { y: [14, 16], speed: 0.5 },
    ],
    boards: [rect(1, 10.5, 6, 1), rect(5, 12.5, 6, 1), rect(2, 14.5, 6, 1)],
    script: (w) => {
      w.wait(2);
      w.cut([6, 9.5], [6, 16.5]);
      w.put(1, 0, [4, 4]);
      w.wait(2);
      w.cut([6, 9.5], [6, 16.5]);
      w.put(0, 2, [6, 3]);
      w.put(1, 1, [7, 4]);
      w.put(1, 2, [9, 4]);
      w.put(2, 0, [3, 5]);
      w.put(2, 1, [5, 5]);
      w.put(0, 0, [3, 3]);
      w.wait(2);
      w.cut([9, 9.5], [9, 16.5]);
      w.put(0, 1, [4, 3]);
      w.put(0, 2, [5, 3]);
      w.put(2, 2, [6, 5]);
      w.put(2, 3, [7, 5]);
    },
  }),
  build({
    id: 'c11-tail-swap',
    name: 'Tail Swap',
    difficulty: 9,
    objective: 'Re-pair the tails: three boards, one slanted cut, three new boards.',
    hint: 'Slant the stroke so it crosses all three boards at once. The slanted ends all fit each other, so any left piece joins any right piece, and each pair makes a plain board of a new length. Stack them with the long ones on the outside.',
    lanes: [
      { y: [10, 12], speed: 1 },
      { y: [12, 14], speed: -0.5 },
      { y: [14, 16], speed: 0.5 },
    ],
    boards: [rect(1, 10.5, 6, 1), rect(5, 12.5, 6, 1), rect(5, 14.5, 6, 1)],
    script: (w) => {
      w.wait(1);
      w.cut([4.5, 9.5], [11.5, 16.5]);
      w.put(0, 0, [2, 2]);
      w.put(1, 1, [5.5, 2]);
      w.put(1, 0, [2, 3]);
      w.put(2, 1, [5, 3]);
      w.put(2, 0, [2, 4]);
      w.put(0, 1, [6, 4]);
    },
  }),
  build({
    id: 'c11-boss',
    name: 'Night Freight',
    difficulty: 9.5,
    objective: 'Raise the pipe organ, grain upright, from four boards on four belts. Two cuts.',
    hint: 'Four belts, four speeds. Saw all four boards together, take the pieces that are finished off the belt, then wait for the second stroke to catch four pieces at once. Every pipe stands upright.',
    lanes: [
      { y: [10, 12], speed: 1 },
      { y: [12, 14], speed: -1 },
      { y: [14, 16], speed: 0.5 },
      { y: [16, 18], speed: -0.5 },
    ],
    boards: [rect(1, 10.5, 6, 1), rect(5, 12.5, 6, 1), rect(2, 14.5, 6, 1), rect(4, 16.5, 6, 1)],
    grain: 'vertical',
    script: (w) => {
      const pipe = (board: number, k: number, col: number, len: number) => w.put(board, k, [col, 9.5 - len], 90);
      w.wait(2);
      w.cut([6, 9.5], [6, 17.9]);
      pipe(0, 1, 5, 3);
      pipe(1, 0, 6, 3);
      pipe(2, 1, 7, 3);
      pipe(3, 0, 8, 3);
      w.wait(2);
      w.cut([6.5, 9.5], [6.5, 17.9]);
      pipe(1, 2, 1, 0.5);
      pipe(0, 0, 2, 1.5);
      pipe(0, 1, 3, 1.5);
      pipe(1, 1, 4, 2.5);
      pipe(2, 0, 9, 2.5);
      pipe(3, 1, 10, 1.5);
      pipe(3, 2, 11, 1.5);
      pipe(2, 1, 12, 0.5);
    },
  }),
];
