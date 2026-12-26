import { rect, translatePolygon } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import type { LevelDef } from '../levelTypes';

/*
 * Workshop Rules track: one new tool or wood rule at a time, then pairs of them. Planks sit
 * in the lower half of the bench, targets in the upper half.
 */

/** Knot outline: a 12-sided oval. */
function knot(cx: number, cy: number, rx: number, ry: number): Polygon {
  return Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

// Wave: a zigzag jigsaw line; the halves swap sides so the zigzags face outwards.
const WAVE_L: Polygon = [[2, 13], [6, 13], [6.75, 13.75], [5.25, 15.25], [6, 16], [2, 16]];
const WAVE_R: Polygon = [[6, 13], [10, 13], [10, 16], [6, 16], [5.25, 15.25], [6.75, 13.75]];

// Puzzle piece: a knob is cut out of the top edge and becomes the tab on the bottom edge.
const KNOB: Polygon = [[5.5, 13], [5.5, 13.5], [4.75, 14.25], [5, 15], [7, 15], [7.25, 14.25], [6.5, 13.5], [6.5, 13]];
const BLANK: Polygon = [
  [3, 13], [5.5, 13], [5.5, 13.5], [4.75, 14.25], [5, 15], [7, 15], [7.25, 14.25], [6.5, 13.5], [6.5, 13], [9, 13], [9, 16], [3, 16],
];

// Battlements: three 0.5 notches chiselled out of the wall top.
const MERLONS = [4, 5, 6, 7].map((x) => rect(x, 3, 0.5, 0.5));

export const workshopLevels: LevelDef[] = [
  {
    id: 'w-wave',
    name: 'Wave',
    difficulty: 3,
    objective: 'Cut the zigzag with the jigsaw and swap the halves.',
    hint: 'Pick the jigsaw and draw the zigzag from the top edge to the bottom edge, then swap the two halves.',
    plank: { shape: rect(2, 13, 8, 3), material: 'oak' },
    target: [translatePolygon(WAVE_R, -4, -10), translatePolygon(WAVE_L, 4, -10)],
    parCuts: 1,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: [[5.6, 12.6], [6.75, 13.75], [5.25, 15.25], [6.4, 16.4]] },
      { type: 'move', pick: [3, 14], anchor: [2, 13], to: [6, 3] },
      { type: 'move', pick: [9, 14], anchor: [10, 13], to: [6, 3] },
    ],
  },
  {
    id: 'w-floorboards',
    name: 'Floorboards',
    difficulty: 3.5,
    objective: 'Lay the boards with the grain running up and down.',
    hint: 'Saw three equal boards and stand each one upright. Lying flat, the grain would run the wrong way.',
    plank: { shape: rect(1.5, 14, 9, 1), material: 'oak' },
    target: [rect(4.5, 3, 3, 3)],
    grain: 'vertical',
    parCuts: 2,
    solution: [
      { type: 'cut', from: [4.5, 13.5], to: [4.5, 15.5] },
      { type: 'cut', from: [7.5, 13.5], to: [7.5, 15.5] },
      { type: 'move', pick: [3, 14.5], rotate: 90, anchor: [1.5, 15], to: [4.5, 3] },
      { type: 'move', pick: [6, 14.5], rotate: 90, anchor: [4.5, 15], to: [5.5, 3] },
      { type: 'move', pick: [9, 14.5], rotate: 90, anchor: [7.5, 15], to: [6.5, 3] },
    ],
  },
  {
    id: 'w-coat-hook',
    name: 'Coat Hook',
    difficulty: 4,
    objective: 'Build the hook with the grain running side to side.',
    hint: 'The upright can’t be one board turned on end. Build it from two short blocks instead.',
    plank: { shape: rect(2, 13, 8, 2), material: 'oak' },
    target: [rect(3, 2, 4, 2), rect(3, 4, 2, 4)],
    grain: 'horizontal',
    parCuts: 2,
    solution: [
      { type: 'cut', from: [6, 12.5], to: [6, 15.5] },
      { type: 'cut', from: [8, 12.5], to: [8, 15.5] },
      { type: 'move', pick: [3, 14], anchor: [2, 13], to: [3, 2] },
      { type: 'move', pick: [7, 14], anchor: [6, 13], to: [3, 4] },
      { type: 'move', pick: [9, 14], anchor: [8, 13], to: [3, 6] },
    ],
  },
  {
    id: 'w-knotty-pine',
    name: 'Knotty Pine',
    difficulty: 4,
    objective: 'Fill the outline with clear wood. No knots may show.',
    hint: 'Saw off both knotty ends. The clear middle fits exactly.',
    plank: { shape: rect(1, 13, 10, 2), material: 'pine' },
    knots: [knot(2.5, 14, 0.45, 0.3), knot(9.2, 14, 0.45, 0.3)],
    target: [rect(4, 3, 4, 2)],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [4, 12.5], to: [4, 15.5] },
      { type: 'cut', from: [8, 12.5], to: [8, 15.5] },
      { type: 'move', pick: [6, 14], anchor: [4, 13], to: [4, 3] },
    ],
  },
  {
    id: 'w-two-offcuts',
    name: 'Two Offcuts',
    difficulty: 4.5,
    objective: 'Use both boards to fill the outline.',
    hint: 'The long board makes most of the top bar. Cut the short one to finish the bar and the leg.',
    plank: { shape: rect(1, 13, 3, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(6, 13, 5, 2), material: 'walnut' }],
    target: [rect(3, 2, 6, 2), rect(3, 4, 2, 2)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [2, 12.5], to: [2, 15.5] },
      { type: 'move', pick: [8, 14], anchor: [6, 13], to: [3, 2] },
      { type: 'move', pick: [1.5, 14], anchor: [1, 13], to: [8, 2] },
      { type: 'move', pick: [3, 14], anchor: [2, 13], to: [3, 4] },
    ],
  },
  {
    id: 'w-mirror-image',
    name: 'Mirror Image',
    difficulty: 5,
    objective: 'Make the chevron. This board is finished on both sides.',
    hint: 'Saw the board lengthwise, then flip one half over so it leans the other way.',
    plank: { shape: [[2, 13], [8, 13], [10, 15], [4, 15]], material: 'walnut' },
    target: [
      [[2, 3], [8, 3], [9, 4], [3, 4]],
      [[3, 4], [9, 4], [8, 5], [2, 5]],
    ],
    flippable: true,
    parCuts: 1,
    solution: [
      { type: 'cut', from: [1, 14], to: [11, 14] },
      { type: 'move', pick: [5, 13.5], anchor: [2, 13], to: [2, 3] },
      { type: 'move', pick: [6, 14.5], flip: true, anchor: [9, 14], to: [3, 4] },
    ],
  },
  {
    id: 'w-puzzle-piece',
    name: 'Puzzle Piece',
    difficulty: 5.5,
    objective: 'Cut out the knob and make a jigsaw puzzle piece.',
    hint: 'Start above the top edge, draw down and round the knob, and come back out of the top edge. The knob becomes the tab underneath.',
    plank: { shape: rect(3, 13, 6, 3), material: 'pine' },
    target: [translatePolygon(BLANK, 0, -10), translatePolygon(KNOB, 0, -7)],
    parCuts: 1,
    tools: ['jigsaw'],
    solution: [
      {
        type: 'jigsaw',
        path: [[5.5, 12.6], [5.5, 13.5], [4.75, 14.25], [5, 15], [7, 15], [7.25, 14.25], [6.5, 13.5], [6.5, 12.6]],
      },
      { type: 'move', pick: [4, 15], anchor: [3, 13], to: [3, 3] },
      { type: 'move', pick: [6, 14.5], anchor: [5.5, 13], to: [5.5, 6] },
    ],
  },
  {
    id: 'w-burl',
    name: 'Burl',
    difficulty: 6,
    objective: 'Make the square from clear wood. Mind the knot.',
    hint: 'Rip the clear top strip off first, then halve it without sawing the knotty strip.',
    plank: { shape: rect(2, 12, 8, 3), material: 'pine' },
    knots: [knot(6, 14.5, 0.5, 0.3)],
    target: [rect(4, 2, 4, 4)],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [1, 14], to: [11, 14] },
      { type: 'cut', from: [6, 11.5], to: [6, 14] },
      { type: 'move', pick: [3, 13], anchor: [2, 12], to: [4, 2] },
      { type: 'move', pick: [8, 13], anchor: [6, 12], to: [4, 4] },
    ],
  },
  {
    id: 'w-gable',
    name: 'Gable End',
    difficulty: 6.5,
    objective: 'Build the house: a walnut roof on an oak wall. Boards can be flipped.',
    hint: 'One diagonal cut makes both roof halves, but they lean the same way. Flip one over.',
    plank: { shape: rect(1, 12, 4, 3), material: 'walnut' },
    extraPlanks: [{ shape: rect(7, 12, 4, 3), material: 'oak' }],
    target: [
      [[2, 4], [6, 1], [10, 4]],
      rect(4, 4, 4, 3),
    ],
    flippable: true,
    parCuts: 1,
    solution: [
      { type: 'cut', from: [0.2, 15.6], to: [5.8, 11.4] },
      { type: 'move', pick: [4, 14], anchor: [5, 15], to: [6, 4] },
      { type: 'move', pick: [2, 13], flip: true, rotate: 180, anchor: [1, 12], to: [6, 4] },
      { type: 'move', pick: [9, 13.5], anchor: [7, 12], to: [4, 4] },
    ],
  },
  {
    id: 'w-tenon',
    name: 'Tenon',
    difficulty: 6.5,
    objective: 'Chisel the tenon: notch out both top corners.',
    hint: 'With the chisel, tap the top edge right at each corner.',
    plank: { shape: rect(4, 13, 4, 2), material: 'oak' },
    target: [rect(4.5, 3, 3, 0.5), rect(4, 3.5, 4, 1.5)],
    parCuts: 2,
    tools: ['chisel'],
    solution: [
      { type: 'chisel', at: [4.25, 13] },
      { type: 'chisel', at: [7.75, 13] },
      { type: 'move', pick: [6, 14], anchor: [4, 15], to: [4, 5] },
    ],
  },
  {
    id: 'w-battlements',
    name: 'Battlements',
    difficulty: 7,
    objective: 'Chisel the battlements along the top of the wall.',
    hint: 'Three notches, every other half unit, starting half a unit in from the left.',
    plank: { shape: rect(3, 13, 3.5, 1.5), material: 'walnut' },
    target: [rect(4, 3.5, 3.5, 1), ...MERLONS],
    parCuts: 3,
    tools: ['chisel'],
    solution: [
      { type: 'chisel', at: [3.75, 13] },
      { type: 'chisel', at: [4.75, 13] },
      { type: 'chisel', at: [5.75, 13] },
      { type: 'move', pick: [4, 14], anchor: [3, 14.5], to: [4, 4.5] },
    ],
  },
  {
    id: 'w-long-board',
    name: 'Long Board',
    difficulty: 7.5,
    objective: 'Make the long L from both boards in as few cuts as you can.',
    hint: 'Glue the boards end to end first. Then one saw stroke rips the whole length.',
    plank: { shape: rect(2, 13, 4, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(6, 13, 4, 2), material: 'pine' }],
    target: [rect(2, 2, 8, 1), rect(2, 3, 1, 8)],
    parCuts: 1,
    tools: ['glue'],
    solution: [
      { type: 'glue', a: [4, 14], b: [8, 14] },
      { type: 'cut', from: [1, 14], to: [11, 14] },
      { type: 'move', pick: [5, 13.5], anchor: [2, 13], to: [2, 2] },
      { type: 'move', pick: [5, 14.5], rotate: 90, anchor: [2, 15], to: [2, 3] },
    ],
  },
  {
    id: 'w-glue-up',
    name: 'Glue-up',
    difficulty: 8,
    objective: 'Make the roof truss from both boards with a single cut.',
    hint: 'Glue the boards into a square, saw it corner to corner, and turn one half.',
    plank: { shape: rect(3, 12, 4, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(3, 14, 4, 2), material: 'pine' }],
    target: [[[2, 6], [6, 2], [10, 6]]],
    parCuts: 1,
    tools: ['glue'],
    solution: [
      { type: 'glue', a: [5, 13], b: [5, 15] },
      { type: 'cut', from: [2.5, 16.5], to: [7.5, 11.5] },
      { type: 'move', pick: [6, 15], anchor: [7, 16], to: [6, 6] },
      { type: 'move', pick: [4, 13], rotate: 270, anchor: [3, 12], to: [6, 6] },
    ],
  },
];
