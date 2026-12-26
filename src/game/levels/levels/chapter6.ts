import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import type { LevelDef } from '../levelTypes';

/*
 * Chapter 6 · Timber Yard: wood rules (grain, knots, two-sided/flip, extra planks), mixed with the tools.
 * Campaign slots 51–60; the last level is the boss `c6-boss`. Planks sit in the lower half of the
 * bench, targets in the upper half.
 */

/** Knot outline: a 12-sided oval. */
function knot(cx: number, cy: number, rx: number, ry: number): Polygon {
  return Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

export const chapter6Levels: LevelDef[] = [
  {
    id: 'c6-pickets',
    name: 'Picket Fence',
    difficulty: 8.5,
    objective: 'Build the fence with the grain running up and down.',
    hint: 'Saw the plank into three boards, then stand each one upright. Lying flat, the grain would run the wrong way.',
    plank: { shape: rect(0.5, 13, 11, 2), material: 'oak' },
    target: [rect(3, 4, 2, 3), rect(5, 2, 2, 5), rect(7, 4, 2, 3)],
    grain: 'vertical',
    parCuts: 2,
    solution: [
      { type: 'cut', from: [3.5, 12.5], to: [3.5, 15.5] },
      { type: 'cut', from: [8.5, 12.5], to: [8.5, 15.5] },
      { type: 'move', pick: [2, 14], rotate: 90, anchor: [0.5, 15], to: [3, 4] },
      { type: 'move', pick: [6, 14], rotate: 90, anchor: [3.5, 15], to: [5, 2] },
      { type: 'move', pick: [10, 14], rotate: 90, anchor: [8.5, 15], to: [7, 4] },
    ],
  },
  {
    id: 'c6-clear-stock',
    name: 'Clear Stock',
    difficulty: 8.5,
    objective: 'Make the T from clear wood. No knot may show.',
    hint: 'The knot in the middle of the top strip spoils a long board there. Take the bar from the clean lower strip and the stem from the top.',
    plank: { shape: rect(1, 12, 10, 4), material: 'pine' },
    knots: [knot(6, 13.1, 0.45, 0.3), knot(1.8, 15, 0.45, 0.3), knot(10.2, 15, 0.45, 0.3)],
    target: [rect(3, 2, 6, 2), rect(5, 4, 2, 2)],
    parCuts: 5,
    solution: [
      { type: 'cut', from: [0.5, 14], to: [11.5, 14] },
      { type: 'cut', from: [9, 11.5], to: [9, 16.5] },
      { type: 'cut', from: [7, 11.5], to: [7, 14.1] },
      { type: 'cut', from: [3, 13.9], to: [3, 16.5] },
      { type: 'move', pick: [6, 15], anchor: [3, 14], to: [3, 2] },
      { type: 'move', pick: [8, 13], anchor: [7, 12], to: [5, 4] },
    ],
  },
  {
    id: 'c6-bow-tie',
    name: 'Bow Tie',
    difficulty: 9,
    objective: 'Make the bow tie. This board is finished on both sides, so pieces can be flipped.',
    hint: 'Saw the board in half, then cut each half corner to corner. Two of the four triangles must be flipped over to face the other way.',
    plank: { shape: rect(1, 13, 10, 3), material: 'walnut' },
    target: [
      [[1, 2], [6, 5], [1, 8]],
      [[11, 2], [6, 5], [11, 8]],
    ],
    flippable: true,
    parCuts: 3,
    solution: [
      { type: 'cut', from: [6, 12.5], to: [6, 16.5] },
      { type: 'cut', from: [6.5, 12.7], to: [0.5, 16.3] },
      { type: 'cut', from: [11.5, 12.7], to: [5.5, 16.3] },
      { type: 'move', pick: [2, 13.5], anchor: [1, 13], to: [1, 5] },
      { type: 'move', pick: [5, 15.5], flip: true, anchor: [6, 16], to: [1, 5] },
      { type: 'move', pick: [10, 15.5], anchor: [11, 16], to: [11, 5] },
      { type: 'move', pick: [7, 13.5], flip: true, anchor: [6, 13], to: [11, 5] },
    ],
  },
  {
    id: 'c6-cross-boards',
    name: 'Cross Boards',
    difficulty: 9,
    objective: 'Build the cross. It takes both boards.',
    hint: 'Neither board is enough alone. Halve the tall oak board for the side arms and the walnut one for the top and bottom.',
    plank: { shape: rect(1, 12, 3, 4), material: 'oak' },
    extraPlanks: [{ shape: rect(6, 13, 2, 4), material: 'walnut' }],
    target: [rect(5, 2, 2, 6), rect(3, 4, 6, 2)],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [0.5, 14], to: [4.5, 14] },
      { type: 'cut', from: [5.5, 15], to: [8.5, 15] },
      { type: 'move', pick: [6.5, 14], anchor: [6, 13], to: [5, 2] },
      { type: 'move', pick: [6.5, 16], anchor: [6, 15], to: [5, 6] },
      { type: 'move', pick: [2, 13], anchor: [1, 12], to: [3, 4] },
      { type: 'move', pick: [2, 15], anchor: [1, 14], to: [6, 4] },
    ],
  },
  {
    id: 'c6-stepped-post',
    name: 'Stepped Post',
    difficulty: 9,
    objective: 'Jigsaw the plank, then stand both halves upright. The grain must run up and down.',
    hint: 'Draw the stepped line from the top edge to the bottom edge. Turn both halves upright and stack them so the straight ends meet.',
    plank: { shape: rect(2, 13, 8, 3), material: 'oak' },
    target: [
      [[8, 2], [8, 7], [5, 7], [5, 4], [7, 4], [7, 2]],
      [[8, 7], [8, 10], [7, 10], [7, 12], [5, 12], [5, 7]],
    ],
    grain: 'vertical',
    parCuts: 1,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: [[5, 12.6], [5, 14], [7, 14], [7, 16.4]] },
      { type: 'move', pick: [9, 14.5], rotate: 90, anchor: [10, 16], to: [5, 7] },
      { type: 'move', pick: [3, 14.5], rotate: 90, anchor: [2, 16], to: [5, 7] },
    ],
  },
  {
    id: 'c6-crenel-beam',
    name: 'Crenel Beam',
    difficulty: 9,
    objective: 'Chisel the notches into a beam of clear wood. No knot may show.',
    hint: 'Saw off both knotty ends, then tap the top edge three times. One knot hides inside a notch, so it is chiselled away.',
    plank: { shape: rect(1, 13, 10, 2), material: 'pine' },
    knots: [knot(2.2, 13.8, 0.45, 0.3), knot(9.8, 14.2, 0.45, 0.3), knot(5.75, 13.25, 0.2, 0.2)],
    target: [
      [[3.5, 3], [4, 3], [4, 3.5], [4.5, 3.5], [4.5, 3], [5.5, 3], [5.5, 3.5], [6, 3.5], [6, 3], [7, 3], [7, 3.5], [7.5, 3.5], [7.5, 3], [8.5, 3], [8.5, 5], [3.5, 5]],
    ],
    parCuts: 5,
    tools: ['chisel'],
    solution: [
      { type: 'cut', from: [3.5, 12.5], to: [3.5, 15.5] },
      { type: 'cut', from: [8.5, 12.5], to: [8.5, 15.5] },
      { type: 'chisel', at: [4.25, 13] },
      { type: 'chisel', at: [5.75, 13] },
      { type: 'chisel', at: [7.25, 13] },
      { type: 'move', pick: [6, 14], anchor: [3.5, 13], to: [3.5, 3] },
    ],
  },
  {
    id: 'c6-organ-pipes',
    name: 'Organ Pipes',
    difficulty: 9.5,
    objective: 'Build four upright pipes from all three boards. The grain runs up and down.',
    hint: 'Glue the two short boards end to end for the tallest pipe. Saw the third board into the other three, and stand them all upright.',
    plank: { shape: rect(1, 16, 9, 2), material: 'oak' },
    extraPlanks: [
      { shape: rect(1, 13, 6, 2), material: 'oak' },
      { shape: rect(7, 13, 3, 2), material: 'oak' },
    ],
    target: [rect(2, 2, 2, 9), rect(4, 6, 2, 5), rect(6, 8, 2, 3), rect(8, 10, 2, 1)],
    grain: 'vertical',
    parCuts: 2,
    tools: ['glue'],
    solution: [
      { type: 'glue', a: [3, 14], b: [8.5, 14] },
      { type: 'cut', from: [6, 15.5], to: [6, 18.5] },
      { type: 'cut', from: [9, 15.5], to: [9, 18.5] },
      { type: 'move', pick: [3, 14], rotate: 90, anchor: [1, 15], to: [2, 2] },
      { type: 'move', pick: [3, 17], rotate: 90, anchor: [1, 18], to: [4, 6] },
      { type: 'move', pick: [7.5, 17], rotate: 90, anchor: [6, 18], to: [6, 8] },
      { type: 'move', pick: [9.5, 17], rotate: 90, anchor: [9, 18], to: [8, 10] },
    ],
  },
  {
    id: 'c6-sawtooth-rail',
    name: 'Sawtooth Rail',
    difficulty: 9.5,
    objective: 'Jigsaw the board and rebuild it with both jagged ends. Flip the left half over.',
    hint: 'Cut the zigzag with the jigsaw. The left end of the rail is the right half mirrored, so flip that piece over and turn it round.',
    plank: { shape: rect(2, 13, 8, 3), material: 'walnut' },
    target: [
      [[1, 6], [2.5, 4.5], [1.5, 3.5], [2, 3], [6, 3], [6, 6]],
      [[6, 3], [9, 3], [10.5, 4.5], [9.5, 5.5], [10, 6], [6, 6]],
    ],
    flippable: true,
    parCuts: 1,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: [[4.6, 12.6], [6.5, 14.5], [5.5, 15.5], [6.4, 16.4]] },
      { type: 'move', pick: [3, 14.5], anchor: [2, 13], to: [6, 3] },
      { type: 'move', pick: [8, 14.5], flip: true, rotate: 180, anchor: [10, 16], to: [6, 3] },
    ],
  },
  {
    id: 'c6-inlaid-top',
    name: 'Inlaid Tabletop',
    difficulty: 9.5,
    objective: 'Glue two boards into a tabletop and chisel its four corners. No knot may show.',
    hint: 'Glue the boards first so each saw stroke cuts both at once. Saw off the knotty ends, then chisel every corner. A knot hides in one corner notch.',
    plank: { shape: rect(1, 12, 10, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(1, 14, 10, 2), material: 'pine' }],
    knots: [knot(1.9, 13, 0.5, 0.3), knot(10, 15, 0.5, 0.3), knot(3.25, 12.25, 0.2, 0.2)],
    target: [
      [[3.5, 2], [8.5, 2], [8.5, 2.5], [9, 2.5], [9, 5.5], [8.5, 5.5], [8.5, 6], [3.5, 6], [3.5, 5.5], [3, 5.5], [3, 2.5], [3.5, 2.5]],
    ],
    parCuts: 6,
    tools: ['glue', 'chisel'],
    solution: [
      { type: 'glue', a: [5, 13], b: [5, 15] },
      { type: 'cut', from: [3, 11.5], to: [3, 16.5] },
      { type: 'cut', from: [9, 11.5], to: [9, 16.5] },
      { type: 'chisel', at: [3.25, 12] },
      { type: 'chisel', at: [8.75, 12] },
      { type: 'chisel', at: [3.25, 16] },
      { type: 'chisel', at: [8.75, 16] },
      { type: 'move', pick: [6, 14], anchor: [3, 12], to: [3, 2] },
    ],
  },
  {
    id: 'c6-boss',
    name: 'The Timber Yard',
    difficulty: 10,
    objective: 'Build the barn. Grain runs side to side, knots mustn’t show, and boards can be flipped.',
    hint: 'Glue the two oak boards, saw off the knotty ends, jigsaw the arched door and chisel the eaves. Cut the walnut board corner to corner: one roof half needs flipping.',
    plank: { shape: rect(1, 10.5, 8, 2), material: 'oak' },
    extraPlanks: [
      { shape: rect(1, 12.5, 8, 2), material: 'oak' },
      { shape: rect(4, 15, 4, 3), material: 'walnut' },
    ],
    knots: [knot(1.5, 11.5, 0.4, 0.3), knot(8.5, 13.5, 0.4, 0.3)],
    target: [
      [[2, 5.5], [10, 5.5], [6, 2.5]],
      [[3.5, 5.5], [8.5, 5.5], [8.5, 6], [9, 6], [9, 9.5], [6.5, 9.5], [6.5, 8.5], [6, 8], [5.5, 8.5], [5.5, 9.5], [3, 9.5], [3, 6], [3.5, 6]],
    ],
    grain: 'horizontal',
    flippable: true,
    parCuts: 6,
    tools: ['glue', 'jigsaw', 'chisel'],
    solution: [
      { type: 'glue', a: [5, 11.5], b: [5, 13.5] },
      { type: 'cut', from: [2, 10], to: [2, 14.8] },
      { type: 'cut', from: [8, 10], to: [8, 14.8] },
      { type: 'jigsaw', path: [[4.5, 14.9], [4.5, 13.5], [5, 13], [5.5, 13.5], [5.5, 14.9]] },
      { type: 'chisel', at: [2.25, 10.5] },
      { type: 'chisel', at: [7.75, 10.5] },
      { type: 'cut', from: [8.4, 14.7], to: [3.6, 18.3] },
      { type: 'move', pick: [3, 12], anchor: [2, 10.5], to: [3, 5.5] },
      { type: 'move', pick: [7.5, 17.5], anchor: [8, 18], to: [6, 5.5] },
      { type: 'move', pick: [4.5, 15.5], flip: true, rotate: 180, anchor: [4, 15], to: [6, 5.5] },
    ],
  },
];
