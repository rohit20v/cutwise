import { bounds, pointInPolygon, rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 13 · Dovetail Dojo: dovetail chisel notches and interlocking joints. Campaign slots 121–130;
 * the last level is the boss `c13-boss`, the finale of the whole campaign.
 *
 * A dovetail socket has a 0.5 mouth on the edge, is 0.5 deep and 0.75 wide at the bottom; its offcut is
 * a tail with the narrow end where the edge was.
 *
 * Targets are built from the pieces the intended solution produces (as in chapter 7): `carve` writes a
 * board with its sockets and the matching tails, `dock` / `put` place a board / a tail (same transform code
 * as the game's `move`) and return the placed polygon plus the solution step, so the two can't drift apart.
 * Planks sit in the lower half of the bench, targets in the upper half.
 */

const r9 = (v: number) => Math.round(v * 1e9) / 1e9;
const pt = (x: number, y: number): Point => [r9(x), r9(y)];

/** A socket's offcut, in plank frame. `mouth` = centre of its narrow end (also the chisel tap), `n` = direction it reaches into the board. */
interface Tail {
  shape: Polygon;
  mouth: Point;
  n: Point;
  pick: Point;
}

/**
 * `poly` with dovetail sockets cut into it: each `[edge, s]` is the socket on edge `edge` (vertex i → i+1)
 * with its mouth starting `s` along the edge (a multiple of 0.5). `tails[k]` is the offcut of `sockets[k]`.
 */
function carve(poly: Polygon, sockets: [number, number][]): { shape: Polygon; tails: Tail[] } {
  const shape: Polygon = [];
  const tails: Tail[] = new Array(sockets.length);
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let nx = -uy;
    let ny = ux;
    if (!pointInPolygon([mid[0] + nx * 1e-4, mid[1] + ny * 1e-4], poly)) {
      nx = uy;
      ny = -ux;
    }
    shape.push(a);
    sockets
      .map((s, k) => ({ edge: s[0], s: s[1], k }))
      .filter((s) => s.edge === i)
      .sort((p, q) => p.s - q.s)
      .forEach(({ s, k }) => {
        const e0 = pt(a[0] + ux * s, a[1] + uy * s);
        const e1 = pt(e0[0] + ux * 0.5, e0[1] + uy * 0.5);
        const bottomEnd = pt(e1[0] + nx * 0.5 + ux * 0.125, e1[1] + ny * 0.5 + uy * 0.125);
        const bottomStart = pt(e0[0] + nx * 0.5 - ux * 0.125, e0[1] + ny * 0.5 - uy * 0.125);
        shape.push(e0, bottomStart, bottomEnd, e1);
        const mouth = pt(e0[0] + ux * 0.25, e0[1] + uy * 0.25);
        tails[k] = { shape: [e0, e1, bottomEnd, bottomStart], mouth, n: [nx, ny], pick: pt(mouth[0] + nx * 0.25, mouth[1] + ny * 0.25) };
      });
  });
  return { shape, tails };
}

function place(
  shape: Polygon,
  pick: Point,
  anchor: Point,
  to: Point,
  rot = 0,
): { poly: Polygon; step: SolutionStep } {
  const poly = transformPolygon(placeByAnchor(rot, anchor, to), shape);
  const step: SolutionStep = { type: 'move', pick, anchor, to, ...(rot ? { rotate: rot } : {}) };
  return { poly, step };
}

/** Moves a board (turned by `rot`) so the corner of its bounding box lands on (minX, minY). */
function dock(shape: Polygon, pick: Point, rot: number, minX: number, minY: number) {
  const anchor = shape[0];
  const b = bounds(transformPolygon(placeByAnchor(rot, anchor, [0, 0]), shape));
  return place(shape, pick, anchor, [r9(minX - b.minX), r9(minY - b.minY)], rot);
}

/** Moves a tail so its narrow end sits at `at` and it reaches along `out` (a unit axis vector). */
function put(t: Tail, at: Point, out: Point) {
  const deg = ((Math.atan2(out[1], out[0]) - Math.atan2(t.n[1], t.n[0])) * 180) / Math.PI;
  return place(t.shape, t.pick, t.mouth, at, (Math.round(deg) + 360) % 360);
}

const L: Point = [-1, 0];
const R: Point = [1, 0];
const U: Point = [0, -1];
const D: Point = [0, 1];

/** Knot outline: a 12-sided oval. */
function knot(cx: number, cy: number, rx: number, ry: number): Polygon {
  return Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12) * Math.PI * 2;
    return [r9(cx + Math.cos(a) * rx), r9(cy + Math.sin(a) * ry)];
  });
}

const chisel = (t: Tail): SolutionStep => ({ type: 'chisel', at: t.mouth });

/* 122 · Peg Rail: three sockets in the top edge; the tails hang from the bottom edge, wide end down. */
const railBoard = carve(rect(3, 13, 6, 2), [[0, 1], [0, 2.5], [0, 4]]);
const railPlace = dock(railBoard.shape, [6, 14.5], 0, 3, 3);
const railPegs = [4, 6, 8].map((x, k) => put(railBoard.tails[k], pt(x, 5), D));

/* 123 · Butterfly Key: two sockets, then one saw cut. The halves go a gap apart; both tails, wide ends together, bridge it. */
const keyHalfL = carve(rect(3, 13, 3, 2), [[0, 1]]);
const keyHalfR = carve(rect(6, 13, 3, 2), [[0, 1]]);
const keyL = dock(keyHalfL.shape, [4.5, 14.5], 0, 2, 3);
const keyR = dock(keyHalfR.shape, [8, 14.5], 0, 6, 3);
const keyT1 = put(keyHalfL.tails[0], pt(5, 4), R);
const keyT2 = put(keyHalfR.tails[0], pt(6, 4), L);

/* 124 · Double Block: two glued boards, two sockets in the top and two in the bottom; the tails stand out of the sides. */
const blockCarved = carve(rect(3, 12, 5, 4), [[0, 1], [0, 3], [2, 1], [2, 3]]);
const blockPlace = dock(blockCarved.shape, [5.5, 14], 0, 4, 3);
const blockPegs = [
  put(blockCarved.tails[0], pt(4, 4), L),
  put(blockCarved.tails[1], pt(4, 6), L),
  put(blockCarved.tails[2], pt(9, 4), R),
  put(blockCarved.tails[3], pt(9, 6), R),
];

/* 125 · Coat Rack: saw a post off the top, chisel three sockets in the bottom of the rest, stand the tails up as pegs. */
const rackPost = dock(rect(2, 12, 7, 1), [5.5, 12.5], 90, 2, 2);
const rackShelf = carve(rect(2, 13, 7, 2), [[2, 1.5], [2, 3.5], [2, 5.5]]);
const rackShelfPlace = dock(rackShelf.shape, [5.5, 13.5], 0, 3, 7);
const rackPegs = [4, 6.5, 9].map((x, k) => put(rackShelf.tails[k], pt(x, 7), U));

/* 126 · Side Pegs: three boards (grain along the length, so nothing may turn) with a socket in one end each; the tails slide to other boards' ends. */
const sideT = carve(rect(2, 12, 8, 2), [[3, 0.5]]);
const sideM = carve(rect(2, 14, 8, 2), [[1, 0.5]]);
const sideB = carve(rect(2, 16, 8, 2), [[3, 0.5]]);
const sideTP = dock(sideT.shape, [6, 13], 0, 3, 3);
const sideMP = dock(sideM.shape, [6, 15], 0, 3, 5);
const sideBP = dock(sideB.shape, [6, 17], 0, 3, 7);
const sideTail0 = put(sideT.tails[0], pt(11, 6), R);
const sideTail1 = put(sideM.tails[0], pt(3, 4), L);
const sideTail2 = put(sideB.tails[0], pt(11, 4), R);

/* 127 · Knotty Pillar: a knot spoils the left of the plank. Saw a clear board, stand it up (grain runs up and down), socket one side and peg the other. */
const pillarBoard = carve(rect(5, 12, 6, 2), [[0, 1.5], [0, 3.5]]);
const pillarPlace = dock(pillarBoard.shape, [8, 13.5], 90, 4, 3);
const pillarPegs = [4, 7].map((y, k) => put(pillarBoard.tails[k], pt(4, y), L));

/* 128 · Pegged Chain: three sockets, three saw cuts; four boards with a tail between each pair. */
const chainPlank = [rect(1, 12, 2.5, 2), rect(3.5, 12, 2, 2), rect(5.5, 12, 2.5, 2), rect(8, 12, 2, 2)];
const chainA = carve(chainPlank[0], [[0, 1]]);
const chainB = carve(chainPlank[1], [[0, 1]]);
const chainC = carve(chainPlank[2], [[0, 1.5]]);
const chainAP = dock(chainA.shape, [2, 13.5], 0, 1, 3);
const chainBP = dock(chainB.shape, [4.5, 13.5], 0, 4, 3);
const chainCP = dock(chainC.shape, [6.5, 13.5], 0, 6.5, 3);
const chainDP = dock(chainPlank[3], [9, 13], 0, 9.5, 3);
const chainT = [put(chainA.tails[0], pt(3.5, 4), R), put(chainB.tails[0], pt(6, 4), R), put(chainC.tails[0], pt(9, 4), R)];

/* 129 · Dovetail Box: two sides stand either end of a base, a tail joining each corner; the sides' own sockets give them feet. */
const boxBase = carve(rect(7, 12, 5, 2), [[0, 1], [0, 3]]);
const boxSideL = carve(rect(1, 12, 5, 2), [[3, 0.5]]);
const boxSideR = carve(rect(1, 14, 5, 2), [[3, 0.5]]);
const boxBaseP = dock(boxBase.shape, [9.5, 13.5], 0, 3.5, 6);
const boxL = dock(boxSideL.shape, [3.5, 13], 90, 1, 3);
const boxR = dock(boxSideR.shape, [3.5, 15], 90, 9, 3);
const boxJoin = [put(boxBase.tails[0], pt(3, 7), R), put(boxBase.tails[1], pt(8.5, 7), R)];
const boxFeet = [put(boxSideL.tails[0], pt(2, 8), D), put(boxSideR.tails[0], pt(10, 8), D)];

/* 130 · Grand Finale: glue two oak/walnut boards, three saw cuts leave two 4 × 4 blocks (the knots sit in the offcuts). Each block gets two sockets
   in its top edge. Stood up with the grain vertical they make a gate: a peg on each outer side and a butterfly key between them. */
const gateBlockA = carve(rect(2, 12, 4, 4), [[0, 0.5], [0, 2.5]]);
const gateBlockB = carve(rect(6, 12, 4, 4), [[0, 0.5], [0, 2.5]]);
const gateA = dock(gateBlockA.shape, [4, 14], 270, 1.5, 3);
const gateB = dock(gateBlockB.shape, [8, 14], 90, 6.5, 3);
const gatePegL = put(gateBlockA.tails[1], pt(1.5, 5), L);
const gateKeyL = put(gateBlockA.tails[0], pt(5.5, 5), R);
const gateKeyR = put(gateBlockB.tails[0], pt(6.5, 5), L);
const gatePegR = put(gateBlockB.tails[1], pt(10.5, 5), R);

export const chapter13Levels: LevelDef[] = [
  /* 121 · Drawer Front: two sockets in the top edge; their tails turn a quarter each way and stand out
     of the ends, narrow end against the board. */
  {
    id: 'c13-drawer-front',
    name: 'Drawer Front',
    difficulty: 6,
    objective: 'Chisel two sockets and fit their tails to the ends of the board.',
    hint: 'This chisel cuts dovetails: narrow at the edge, wider inside. Tap the top edge twice; each chip is a tail. Turn the tails so the narrow end meets the board.',
    plank: { shape: [[4, 13], [8, 13], [8, 15], [4, 15]], material: 'walnut' },
    tools: ['chisel'],
    notch: 'dovetail',
    target: [
      [
        [4, 4], [5, 4], [4.875, 4.5], [5.625, 4.5], [5.5, 4], [6.5, 4], [6.375, 4.5], [7.125, 4.5], [7, 4], [8, 4],
        [8, 4.75], [8.5, 4.625], [8.5, 5.375], [8, 5.25], [8, 6], [4, 6], [4, 5.25], [3.5, 5.375], [3.5, 4.625], [4, 4.75],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'chisel', at: [5.25, 13] },
      { type: 'chisel', at: [6.75, 13] },
      { type: 'move', pick: [6, 14.5], anchor: [4, 13], to: [4, 4] },
      { type: 'move', pick: [5.25, 13.25], rotate: 90, anchor: [5.25, 13], to: [4, 5] },
      { type: 'move', pick: [6.75, 13.25], rotate: 270, anchor: [6.75, 13], to: [8, 5] },
    ],
  },

  /* 122 · Peg Rail */
  {
    id: 'c13-peg-rail',
    name: 'Peg Rail',
    difficulty: 6.5,
    objective: 'Chisel three sockets in the top and hang the tails under the board.',
    hint: 'Tap the top edge three times, leaving gaps. Each tail goes under the board with its narrow end against the edge and its wide end down.',
    plank: { shape: rect(3, 13, 6, 2), material: 'oak' },
    tools: ['chisel'],
    notch: 'dovetail',
    target: [railPlace.poly, ...railPegs.map((p) => p.poly)],
    parCuts: 3,
    solution: [...railBoard.tails.map(chisel), railPlace.step, ...railPegs.map((p) => p.step)],
  },
  /* 123 · Butterfly Key */
  {
    id: 'c13-butterfly-key',
    name: 'Butterfly Key',
    difficulty: 7,
    objective: 'Chisel two sockets, saw the board in two and bridge the gap with the tails.',
    hint: 'One socket each side of the middle, then saw down the middle. Leave a gap of one between the halves and set the tails in it, wide ends together.',
    plank: { shape: rect(3, 13, 6, 2), material: 'walnut' },
    tools: ['chisel'],
    notch: 'dovetail',
    target: [keyL.poly, keyR.poly, keyT1.poly, keyT2.poly],
    parCuts: 3,
    solution: [
      chisel(keyHalfL.tails[0]),
      chisel(keyHalfR.tails[0]),
      { type: 'cut', from: [6, 12.6], to: [6, 15.4] },
      keyL.step,
      keyR.step,
      keyT1.step,
      keyT2.step,
    ],
  },
  /* 124 · Double Block */
  {
    id: 'c13-double-block',
    name: 'Double Block',
    difficulty: 7.5,
    objective: 'Glue the boards, chisel two sockets top and bottom, and stand the tails out of the sides.',
    hint: 'Glue first so the block is one piece. Tap two sockets in the top edge and two in the bottom. Turn the tails so the narrow end meets the side: top tails to the left, bottom tails to the right.',
    plank: { shape: rect(3, 12, 5, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(3, 14, 5, 2), material: 'pine' }],
    tools: ['glue', 'chisel'],
    notch: 'dovetail',
    target: [blockPlace.poly, ...blockPegs.map((p) => p.poly)],
    parCuts: 4,
    solution: [
      { type: 'glue', a: [5.5, 13], b: [5.5, 15] },
      ...blockCarved.tails.map(chisel),
      blockPlace.step,
      ...blockPegs.map((p) => p.step),
    ],
  },
  /* 125 · Coat Rack */
  {
    id: 'c13-coat-rack',
    name: 'Coat Rack',
    difficulty: 8,
    objective: 'Make a post and a shelf; chisel three sockets in the shelf and stand the tails up as pegs.',
    hint: 'Saw the thin strip off the top for the post and stand it upright at the left. Chisel the bottom edge of the shelf three times and set the tails on its top edge.',
    plank: { shape: rect(2, 12, 7, 3), material: 'oak' },
    tools: ['chisel'],
    notch: 'dovetail',
    target: [rackPost.poly, rackShelfPlace.poly, ...rackPegs.map((p) => p.poly)],
    parCuts: 4,
    solution: [
      { type: 'cut', from: [1.6, 13], to: [9.4, 13] },
      ...rackShelf.tails.map(chisel),
      rackPost.step,
      rackShelfPlace.step,
      ...rackPegs.map((p) => p.step),
    ],
  },
  /* 126 · Side Pegs */
  {
    id: 'c13-side-pegs',
    name: 'Side Pegs',
    difficulty: 8,
    objective: 'Stack three boards, chisel a socket in the end of each and move the tails to other boards. The grain must stay lengthways.',
    hint: 'Saw the plank into three strips and chisel one end of each: the left end of the top and bottom strips, the right end of the middle. Boards and tails can slide but not turn. Fit each tail to a flat end.',
    plank: { shape: rect(2, 12, 8, 6), material: 'oak' },
    tools: ['chisel'],
    notch: 'dovetail',
    grain: 'horizontal',
    target: [sideTP.poly, sideMP.poly, sideBP.poly, sideTail0.poly, sideTail1.poly, sideTail2.poly],
    parCuts: 5,
    solution: [
      { type: 'cut', from: [1.6, 14], to: [10.4, 14] },
      { type: 'cut', from: [1.6, 16], to: [10.4, 16] },
      chisel(sideT.tails[0]),
      chisel(sideM.tails[0]),
      chisel(sideB.tails[0]),
      sideTP.step,
      sideMP.step,
      sideBP.step,
      sideTail0.step,
      sideTail1.step,
      sideTail2.step,
    ],
  },
  /* 127 · Knotty Pillar */
  {
    id: 'c13-knotty-pillar',
    name: 'Knotty Pillar',
    difficulty: 8.5,
    objective: 'Cut a clear board, stand it up with the grain vertical, socket one side and peg the other.',
    hint: 'The knot is at the left end, so use the right of the plank. Saw off a strip and then the left end, chisel the top edge twice and turn the board upright. Pegs go on the left side.',
    plank: { shape: rect(2, 12, 9, 3), material: 'pine' },
    knots: [knot(3.2, 13, 0.45, 0.3), knot(9.5, 14.5, 0.4, 0.25)],
    tools: ['chisel'],
    notch: 'dovetail',
    grain: 'vertical',
    target: [pillarPlace.poly, ...pillarPegs.map((p) => p.poly)],
    parCuts: 4,
    solution: [
      { type: 'cut', from: [1.6, 14], to: [11.4, 14] },
      { type: 'cut', from: [5, 11.6], to: [5, 14.1] },
      ...pillarBoard.tails.map(chisel),
      pillarPlace.step,
      ...pillarPegs.map((p) => p.step),
    ],
  },
  /* 128 · Pegged Chain */
  {
    id: 'c13-pegged-chain',
    name: 'Pegged Chain',
    difficulty: 9,
    objective: 'Make four boards in a row with a tail between each pair.',
    hint: 'Chisel the top edge three times, then saw the plank into four boards, with every socket in one of the first three. Leave a gap of one half between boards and put a tail in each gap, narrow end on the left board.',
    plank: { shape: rect(1, 12, 9, 2), material: 'walnut' },
    tools: ['chisel'],
    notch: 'dovetail',
    target: [chainAP.poly, chainT[0].poly, chainBP.poly, chainT[1].poly, chainCP.poly, chainT[2].poly, chainDP.poly],
    parCuts: 6,
    solution: [
      chisel(chainA.tails[0]),
      chisel(chainB.tails[0]),
      chisel(chainC.tails[0]),
      { type: 'cut', from: [3.5, 11.6], to: [3.5, 14.4] },
      { type: 'cut', from: [5.5, 11.6], to: [5.5, 14.4] },
      { type: 'cut', from: [8, 11.6], to: [8, 14.4] },
      chainAP.step,
      chainBP.step,
      chainCP.step,
      chainDP.step,
      ...chainT.map((p) => p.step),
    ],
  },
  /* 129 · Dovetail Box */
  {
    id: 'c13-dovetail-box',
    name: 'Dovetail Box',
    difficulty: 9.5,
    objective: 'Build the box: a base between two tall sides, a tail at each corner and a foot under each side.',
    hint: 'Saw the big board into two strips for the sides and stand them up. Chisel two sockets in the top of the base and one in the left end of each strip. Base tails go in the corners, strip tails under the sides.',
    plank: { shape: rect(1, 12, 5, 4), material: 'oak' },
    extraPlanks: [{ shape: rect(7, 12, 5, 2), material: 'pine' }],
    tools: ['chisel'],
    notch: 'dovetail',
    target: [boxL.poly, boxBaseP.poly, boxR.poly, ...boxJoin.map((p) => p.poly), ...boxFeet.map((p) => p.poly)],
    parCuts: 5,
    solution: [
      { type: 'cut', from: [0.6, 14], to: [6.4, 14] },
      chisel(boxSideL.tails[0]),
      chisel(boxSideR.tails[0]),
      chisel(boxBase.tails[0]),
      chisel(boxBase.tails[1]),
      boxL.step,
      boxR.step,
      boxBaseP.step,
      ...boxJoin.map((p) => p.step),
      ...boxFeet.map((p) => p.step),
    ],
  },
  /* 130 · Grand Finale */
  {
    id: 'c13-boss',
    name: 'The Joiner’s Gate',
    difficulty: 10,
    objective: 'Build the gate: two upright blocks, a butterfly key between them and a peg on each outer side. Grain up and down, no knots showing.',
    hint: 'Glue the boards. Saw off both ends, where the knots are, then saw the middle in two. Chisel each block’s top edge twice, turn both blocks upright and fit the four tails: two pegs outside, two for the key.',
    plank: { shape: rect(0, 12, 12, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(0, 14, 12, 2), material: 'walnut' }],
    knots: [knot(0.9, 13, 0.45, 0.3), knot(11.1, 15, 0.45, 0.3)],
    tools: ['glue', 'chisel'],
    notch: 'dovetail',
    grain: 'vertical',
    target: [gatePegL.poly, gateA.poly, gateKeyL.poly, gateKeyR.poly, gateB.poly, gatePegR.poly],
    parCuts: 7,
    solution: [
      { type: 'glue', a: [6, 13], b: [6, 15] },
      { type: 'cut', from: [2, 11.6], to: [2, 16.4] },
      { type: 'cut', from: [6, 11.6], to: [6, 16.4] },
      { type: 'cut', from: [10, 11.6], to: [10, 16.4] },
      chisel(gateBlockA.tails[0]),
      chisel(gateBlockA.tails[1]),
      chisel(gateBlockB.tails[0]),
      chisel(gateBlockB.tails[1]),
      gateA.step,
      gateB.step,
      gatePegL.step,
      gateKeyL.step,
      gateKeyR.step,
      gatePegR.step,
    ],
  },
];
