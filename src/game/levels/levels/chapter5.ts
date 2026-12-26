import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 5 · The Tool Wall. The jigsaw, chisel and glue join the main campaign: one new tool per
 * level at 41–43, then pairs and trios, ending at the boss. Planks sit in the lower half of the
 * bench, targets in the upper half.
 *
 * Targets are built from the pieces the intended solution produces: `put` places a piece shape
 * (plank frame) exactly the way the game's `move` does, and returns both the placed polygon (for
 * the target) and the matching solution step, so the two can't drift apart.
 */

const COS_SIN: Record<number, [number, number]> = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] };

function put(shape: Polygon, pick: Point, rot: 0 | 90 | 180 | 270, anchor: Point, to: Point): { poly: Polygon; step: SolutionStep } {
  const [c, s] = COS_SIN[rot];
  const tx = to[0] - (anchor[0] * c - anchor[1] * s);
  const ty = to[1] - (anchor[0] * s + anchor[1] * c);
  const poly = shape.map(([x, y]): Point => [x * c - y * s + tx, x * s + y * c + ty]);
  const step: SolutionStep = rot ? { type: 'move', pick, rotate: rot, anchor, to } : { type: 'move', pick, anchor, to };
  return { poly, step };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/* 41 · Arrowhead: a chevron cut; the halves swap ends so the point and the notch face outwards. */
const ARROW_L: Polygon = [[3, 13], [4, 13], [5.5, 14.5], [4, 16], [3, 16]];
const ARROW_R: Polygon = [[4, 13], [9, 13], [9, 16], [4, 16], [5.5, 14.5]];
const arrowR = put(ARROW_R, [7, 14.5], 0, [4, 13], [3, 3]);
const arrowL = put(ARROW_L, [3.5, 14.5], 0, [3, 13], [8, 3]);

/* 42 · Key Bitting: two teeth chiselled out of the bottom edge. */
const KEY: Polygon = [[3, 13], [8, 13], [8, 15], [6.5, 15], [6.5, 14.5], [6, 14.5], [6, 15], [4.5, 15], [4.5, 14.5], [4, 14.5], [4, 15], [3, 15]];
const key = put(KEY, [5, 14], 0, [3, 13], [3, 3]);

/* 43 · Leaning Slab: two glued boards, one diagonal, slide the lower half along. */
const slabTop = put([[2, 12], [7, 12], [7, 16]], [6, 13], 0, [2, 12], [1, 2]);
const slabLow = put([[2, 12], [7, 16], [2, 16]], [3, 15], 0, [2, 12], [6, 2]);

/* 44 · Cabriole: chevron jigsaw cut, a saw cut for the cap block, then swap and stack. */
const CAB_L: Polygon = [[2, 13], [5, 13], [6, 14], [5, 15], [2, 15]];
const CAB_R1: Polygon = [[5, 13], [8, 13], [8, 15], [5, 15], [6, 14]];
const cabR1 = put(CAB_R1, [7, 14], 0, [5, 13], [3, 4]);
const cabL = put(CAB_L, [3, 14], 0, [2, 13], [6, 4]);
const cabCap = put(rect(8, 13, 2, 2), [9, 14], 0, [8, 13], [5, 2]);

/* 45 · Pagoda: three tiers sawn from one board; the eaves are chiselled. */
const pagodaBase = put([[3, 14.5], [3.5, 14.5], [3.5, 14], [8.5, 14], [8.5, 14.5], [9, 14.5], [9, 15], [3, 15]], [6, 14.75], 0, [3, 14], [3, 6]);
const pagodaMid = put(rect(3, 13, 4, 1), [5, 13.5], 0, [3, 13], [4, 5]);
const pagodaTop = put(rect(7, 13, 2, 1), [8, 13.5], 0, [7, 13], [5, 4]);

/* 46 · Cornice: three glued boards, one saw cut, step the halves, chisel the dentils. */
const corniceLeft = put(rect(2, 12, 4, 3), [3, 13], 0, [2, 12], [2, 6]);
const corniceRight = put(
  [[6, 12], [7.5, 12], [7.5, 12.5], [8, 12.5], [8, 12], [9, 12], [9, 12.5], [9.5, 12.5], [9.5, 12], [10, 12], [10, 15], [6, 15]],
  [8, 14],
  0,
  [6, 12],
  [6, 5],
);

/* 47 · Diamond Inlay: glue, two V cuts, and the two corner triangles turn to form the lower point. */
const diaMid = put([[6, 12], [10, 16], [2, 16]], [6, 15], 0, [2, 16], [2, 7]);
const diaLeft = put([[2, 12], [6, 12], [2, 16]], [3, 13], 90, [2, 12], [6, 7]);
const diaRight = put([[6, 12], [10, 12], [10, 16]], [9, 13], 270, [10, 12], [6, 7]);

/* 48 · Stair Step: a staircase jigsaw cut through a glued block; slide one half a step. */
const stairUp = put([[2, 12], [8, 12], [8, 15], [6, 15], [6, 14], [4, 14], [4, 13], [2, 13]], [5, 12.5], 0, [2, 12], [4, 3]);
const stairDown = put([[2, 13], [4, 13], [4, 14], [6, 14], [6, 15], [8, 15], [8, 16], [2, 16]], [5, 15.5], 0, [2, 13], [2, 3]);

/* 49 · Tabbed Panel: two knobs jigsawed out of the top edge become tabs on the sides of the panel. */
const KNOB_A = 3.5;
const KNOB_B = 6.5;
const knobShape = (a: number): Polygon => [[a, 12], [a, 12.4], [r3(a - 0.6), 12.9], [r3(a - 0.4), 13.5], [r3(a + 1.4), 13.5], [r3(a + 1.6), 12.9], [a + 1, 12.4], [a + 1, 12]];
const knobPath = (a: number): Point[] => [[a, 11.6], ...knobShape(a).slice(1, -1), [a + 1, 11.6]];
const PANEL: Polygon = [
  [2, 12],
  ...knobShape(KNOB_A),
  ...knobShape(KNOB_B),
  [10, 12],
  [10, 14.5],
  [9.5, 14.5],
  [9.5, 15],
  [2.5, 15],
  [2.5, 14.5],
  [2, 14.5],
];
const panelBody = put(PANEL, [2.25, 13.5], 0, [2, 12], [2, 3]);
const panelTabRight = put(knobShape(KNOB_A), [KNOB_A + 0.5, 13], 270, [KNOB_A + 0.5, 12], [10, 4.5]);
const panelTabLeft = put(knobShape(KNOB_B), [KNOB_B + 0.5, 13], 90, [KNOB_B + 0.5, 12], [2, 4.5]);

/* 50 · The Gatehouse (boss): glued block, arched doorway (jigsaw), parapet strip (saw), battlements (chisel). */
const ARCH_UP: Point[] = [[4, 15.2], [4.3, 14.4], [5, 13.8], [6, 13.6], [7, 13.8], [7.7, 14.4], [8, 15.2]];
const gateDome = put([[4, 16], ...ARCH_UP, [8, 16]], [6, 15], 0, [4, 16], [4, 6]);
const gateWall = put(
  [
    [2, 13.5], [2.5, 13.5], [2.5, 13], [3, 13], [3, 13.5], [3.5, 13.5], [3.5, 13], [8.5, 13], [8.5, 13.5], [9, 13.5], [9, 13], [9.5, 13], [9.5, 13.5], [10, 13.5],
    [10, 16], [8, 16], ...ARCH_UP.slice().reverse(), [4, 16], [2, 16],
  ],
  [3, 14.5],
  0,
  [2, 13],
  [2, 6],
);
const gatePlinth = put(rect(2, 12, 8, 1), [6, 12.5], 0, [2, 12], [2, 9]);

export const chapter5Levels: LevelDef[] = [
  {
    id: 'c5-arrowhead',
    name: 'Arrowhead',
    difficulty: 5,
    objective: 'Cut the chevron with the jigsaw and swap the halves.',
    hint: 'Draw the arrow from the top edge, down to the point and out through the bottom edge. Then put each half at the other end.',
    plank: { shape: rect(3, 13, 6, 3), material: 'oak' },
    target: [arrowR.poly, arrowL.poly],
    parCuts: 1,
    tools: ['jigsaw'],
    coach: 'jigsaw',
    solution: [{ type: 'jigsaw', path: [[3.6, 12.6], [5.5, 14.5], [3.6, 16.4]] }, arrowR.step, arrowL.step],
  },
  {
    id: 'c5-key-bitting',
    name: 'Key Bitting',
    difficulty: 5.5,
    objective: 'Chisel two teeth out of the bottom edge.',
    hint: 'Pick the chisel and tap the bottom edge. Each tap takes out one small square. Leave a gap between the two.',
    plank: { shape: rect(3, 13, 5, 2), material: 'pine' },
    target: [key.poly],
    parCuts: 2,
    tools: ['chisel'],
    coach: 'chisel',
    solution: [{ type: 'chisel', at: [4.25, 15] }, { type: 'chisel', at: [6.25, 15] }, key.step],
  },
  {
    id: 'c5-leaning-slab',
    name: 'Leaning Slab',
    difficulty: 6,
    objective: 'Glue the two boards, saw once, and lean the slab.',
    hint: 'Pick the glue and tap one board, then the other. Saw the block corner to corner and slide the lower half out to the right.',
    plank: { shape: rect(2, 12, 5, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(2, 14, 5, 2), material: 'oak' }],
    target: [slabTop.poly, slabLow.poly],
    parCuts: 1,
    tools: ['glue'],
    coach: 'glue',
    solution: [
      { type: 'glue', a: [4.5, 13], b: [4.5, 15] },
      { type: 'cut', from: [1.5, 11.6], to: [7.5, 16.4] },
      slabTop.step,
      slabLow.step,
    ],
  },
  {
    id: 'c5-cabriole',
    name: 'Cabriole',
    difficulty: 6.5,
    objective: 'Swap the halves of the curved cut, then stand the end block on top.',
    hint: 'Jigsaw the chevron first, then saw the right half to cut off the end block. Rebuild with the pieces swapped and the block on top.',
    plank: { shape: rect(2, 13, 8, 2), material: 'walnut' },
    target: [cabR1.poly, cabL.poly, cabCap.poly],
    parCuts: 2,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: [[4.6, 12.6], [6, 14], [4.6, 15.4]] },
      { type: 'cut', from: [8, 12.6], to: [8, 15.4] },
      cabR1.step,
      cabL.step,
      cabCap.step,
    ],
  },
  {
    id: 'c5-pagoda',
    name: 'Pagoda',
    difficulty: 7,
    objective: 'Build three tiers, and chisel the eaves of the bottom tier.',
    hint: 'Saw off the bottom strip, then split the top strip into a long and a short tier. Stack them, then notch both top corners of the bottom tier.',
    plank: { shape: rect(3, 13, 6, 2), material: 'oak' },
    target: [pagodaBase.poly, pagodaMid.poly, pagodaTop.poly],
    parCuts: 4,
    tools: ['chisel'],
    solution: [
      { type: 'cut', from: [2.6, 14], to: [9.4, 14] },
      { type: 'move', pick: [6, 14.5], anchor: [3, 14], to: [3, 6] },
      { type: 'cut', from: [7, 12.6], to: [7, 14.4] },
      pagodaMid.step,
      pagodaTop.step,
      { type: 'chisel', at: [3.25, 6] },
      { type: 'chisel', at: [8.75, 6] },
    ],
  },
  {
    id: 'c5-cornice',
    name: 'Cornice',
    difficulty: 7.5,
    objective: 'Make the stepped cornice from three boards with a single saw cut.',
    hint: 'Glue all three boards into one block first, so one stroke cuts them all. Raise the right half one step, then chisel the dentils along its top.',
    plank: { shape: rect(2, 12, 8, 1), material: 'pine' },
    extraPlanks: [{ shape: rect(2, 13, 8, 1), material: 'pine' }, { shape: rect(2, 14, 8, 1), material: 'pine' }],
    target: [corniceLeft.poly, corniceRight.poly],
    parCuts: 3,
    tools: ['glue', 'chisel'],
    solution: [
      { type: 'glue', a: [4, 12.5], b: [4, 13.5] },
      { type: 'glue', a: [4, 12.5], b: [4, 14.5] },
      { type: 'cut', from: [6, 11.6], to: [6, 15.4] },
      corniceLeft.step,
      corniceRight.step,
      { type: 'chisel', at: [7.75, 5] },
      { type: 'chisel', at: [9.25, 5] },
    ],
  },
  {
    id: 'c5-diamond',
    name: 'Diamond Inlay',
    difficulty: 8,
    objective: 'Make the diamond from the two boards in two saw cuts.',
    hint: 'Glue the boards, then saw a V down from the middle of the top edge. The two corner pieces turn to make the lower point.',
    plank: { shape: rect(2, 12, 8, 2), material: 'walnut' },
    extraPlanks: [{ shape: rect(2, 14, 8, 2), material: 'walnut' }],
    target: [diaMid.poly, diaLeft.poly, diaRight.poly],
    parCuts: 2,
    tools: ['glue'],
    solution: [
      { type: 'glue', a: [6, 13], b: [6, 15] },
      { type: 'cut', from: [1.6, 16.4], to: [6.4, 11.6] },
      { type: 'cut', from: [5.6, 11.6], to: [10.4, 16.4] },
      diaMid.step,
      diaLeft.step,
      diaRight.step,
    ],
  },
  {
    id: 'c5-stair-step',
    name: 'Stair Step',
    difficulty: 8,
    objective: 'Turn the block into a flat slab with one staircase cut.',
    hint: 'Glue the boards, then jigsaw a staircase across: two steps, each two across and one down. Slide the top half down one step.',
    plank: { shape: rect(2, 12, 6, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(2, 14, 6, 2), material: 'oak' }],
    target: [stairDown.poly, stairUp.poly],
    parCuts: 1,
    tools: ['glue', 'jigsaw'],
    solution: [
      { type: 'glue', a: [5, 13], b: [5, 15] },
      { type: 'jigsaw', path: [[1.7, 13], [4, 13], [4, 14], [6, 14], [6, 15], [8.3, 15]] },
      stairUp.step,
      stairDown.step,
    ],
  },
  {
    id: 'c5-tabbed-panel',
    name: 'Tabbed Panel',
    difficulty: 8.5,
    objective: 'Cut both knobs out of the top and fit them on the sides as tabs.',
    hint: 'Jigsaw each knob out of the top edge, then chisel the two bottom corners. Turn the knobs onto their sides, one on each end of the panel.',
    plank: { shape: rect(2, 12, 8, 3), material: 'walnut' },
    target: [panelBody.poly, panelTabRight.poly, panelTabLeft.poly],
    parCuts: 4,
    tools: ['jigsaw', 'chisel'],
    solution: [
      { type: 'jigsaw', path: knobPath(KNOB_A) },
      { type: 'jigsaw', path: knobPath(KNOB_B) },
      { type: 'chisel', at: [2.25, 15] },
      { type: 'chisel', at: [9.75, 15] },
      panelBody.step,
      panelTabRight.step,
      panelTabLeft.step,
    ],
  },
  {
    id: 'c5-boss',
    name: 'The Gatehouse',
    difficulty: 9,
    objective: 'Build the gatehouse: arched wall, plinth, dome and battlements.',
    hint: 'Glue the boards. Jigsaw the arch up from the bottom edge, saw off the top strip for the plinth, and chisel four notches along the wall top.',
    plank: { shape: rect(2, 12, 8, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(2, 14, 8, 2), material: 'oak' }],
    target: [gatePlinth.poly, gateWall.poly, gateDome.poly],
    parCuts: 6,
    tools: ['jigsaw', 'chisel', 'glue'],
    solution: [
      { type: 'glue', a: [6, 13], b: [6, 15] },
      { type: 'jigsaw', path: [[4, 16.4], [4, 15.2], ...ARCH_UP.slice(1, -1), [8, 15.2], [8, 16.4]] },
      { type: 'cut', from: [1.5, 13], to: [10.5, 13] },
      gatePlinth.step,
      gateWall.step,
      gateDome.step,
      { type: 'chisel', at: [2.25, 6] },
      { type: 'chisel', at: [3.25, 6] },
      { type: 'chisel', at: [8.75, 6] },
      { type: 'chisel', at: [9.75, 6] },
    ],
  },
];
