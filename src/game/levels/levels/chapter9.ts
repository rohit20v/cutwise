import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 9 · Mirror Shop: every cut is mirrored across the mirror line, and every split counts. Campaign
 * slots 81–90; the last level is the boss `c9-boss`.
 *
 * The chapter teaches four things in turn: one stroke can cut a symmetric target (81–82), a reflection
 * landing on empty bench is free and one landing on a second board is useful (83–85), a reflection that
 * lands on the wrong wood costs extra so you move pieces clear first (84), and the mirror combines with the
 * jigsaw, chisel (not mirrored) and glue (a glued block is one piece, so one split not two) (86–90).
 *
 * Targets are built from the pieces the solution produces: `place` puts a piece shape (plank frame) exactly
 * the way the game's `move` does and returns the placed polygon plus the matching solution step.
 * Planks sit in the lower half of the bench, targets in the upper half.
 */

function place(
  shape: Polygon,
  pick: Point,
  anchor: Point,
  to: Point,
  opts: { rot?: number } = {},
): { poly: Polygon; step: SolutionStep } {
  const { rot = 0 } = opts;
  const poly = transformPolygon(placeByAnchor(rot, anchor, to, false), shape);
  const step: SolutionStep = { type: 'move', pick, anchor, to, ...(rot ? { rotate: rot } : {}) };
  return { poly, step };
}

/* 82 · Stop Block: four corners off a square, two strokes. */
const OCTAGON: Polygon = [[4.5, 11], [7.5, 11], [9, 12.5], [9, 15.5], [7.5, 17], [4.5, 17], [3, 15.5], [3, 12.5]];
const octagon = place(OCTAGON, [6, 14], [3, 12.5], [3, 5.5]);

/* 83 · Twin Boards: one stroke trims the matching corner of both boards; they meet in the middle. */
const TWIN_L: Polygon = [[1, 12], [4, 12], [5, 13], [5, 15], [4, 16], [1, 16]];
const TWIN_R: Polygon = [[8, 12], [11, 12], [11, 16], [8, 16], [7, 15], [7, 13]];
const twinL = place(TWIN_L, [2.5, 14], [1, 12], [2, 4]);
const twinR = place(TWIN_R, [9.5, 14], [11, 12], [10, 4]);

/* 84 · Lean-To: slide the board off the mirror (3 left) so the reflections land on bare bench. Shape in plank frame. */
const LEAN: Polygon = [[5.5, 13], [8.5, 13], [8.5, 14], [6.5, 16], [3.5, 16], [3.5, 14.5]];
const lean = place(LEAN, [6, 14.5], [3.5, 16], [3, 9]);

/* 85 · Pyramid: the mirror line runs through the board's middle, so one diagonal becomes an X. Four triangles
   meeting at the centre (6, 14) rebuild as one big triangle. */
const triT = place([[3.5, 11.5], [8.5, 11.5], [6, 14]], [6, 12.2], [6, 14], [6, 9]);
const triB = place([[3.5, 16.5], [8.5, 16.5], [6, 14]], [6, 15.8], [6, 14], [6, 4]);
const triL = place([[3.5, 11.5], [3.5, 16.5], [6, 14]], [4.2, 14], [6, 14], [3.5, 6.5], { rot: 270 });
const triR = place([[8.5, 11.5], [8.5, 16.5], [6, 14]], [7.8, 14], [6, 14], [8.5, 6.5], { rot: 90 });

/* 86 · Barrel Plate: a jigsaw path at the top and another at the bottom round all four corners. */
const SHOULDER_TOP: Point[] = [[2.5, 15], [3.5, 13], [4, 12.5], [5.6, 11.7]];
const SHOULDER_BOTTOM: Point[] = [[2.5, 14], [3.5, 16], [4, 16.5], [5.6, 17.3]];
const BARREL: Polygon = [
  [5, 12], [7, 12], [8, 12.5], [8.5, 13], [9, 14], [9, 15], [8.5, 16], [8, 16.5], [7, 17], [5, 17], [4, 16.5], [3.5, 16], [3, 15], [3, 14], [3.5, 13], [4, 12.5],
];
const barrel = place(BARREL, [6, 14.5], [3, 14], [3, 6]);

/* 87 · Rook: trim both sides with one stroke, then chisel (taps are not mirrored). */
const ROOK: Polygon = [
  [3.5, 12], [4.5, 12], [4.5, 12.5], [5, 12.5], [5, 12], [7, 12], [7, 12.5], [7.5, 12.5], [7.5, 12], [8.5, 12],
  [8.5, 17], [6.5, 17], [6.5, 16.5], [5.5, 16.5], [5.5, 17], [3.5, 17],
];
const rook = place(ROOK, [6, 14], [3.5, 12], [3.5, 5]);

/* 88 · Hex Plate: glue the boards, and each stroke splits one piece instead of two. */
const HEX: Polygon = [[4, 12], [8, 12], [10, 14], [8, 16], [4, 16], [2, 14]];
const hex = place(HEX, [6, 14], [2, 14], [2, 7]);

/* 89 · Heart Plaque: bottom point (saw), a notch (jigsaw, its own reflection) and round shoulders (jigsaw). */
const HEART: Polygon = [
  [6, 12], [6.5, 11], [7, 11], [8, 11.5], [8.5, 12], [9, 13], [9, 14], [6, 17], [3, 14], [3, 13], [3.5, 12], [4, 11.5], [5, 11], [5.5, 11],
];
const heart = place(HEART, [6, 14.5], [6, 17], [6, 9]);

/* 90 · Mirror Manor (boss): glued house with a gable, a doorway and two vents; twin wings on either side. */
const DOOR: Point[] = [[5.2, 16.5], [5.2, 15.2], [5.5, 14.7], [6, 14.5], [6.5, 14.7], [6.8, 15.2], [6.8, 16.5]];
const HOUSE: Polygon = [
  [3, 13.5], [5.5, 12], [6.5, 12], [9, 13.5], [9, 14.5], [8.5, 14.5], [8.5, 15], [9, 15], [9, 16],
  [6.8, 16], ...DOOR.slice(1, -1).reverse(), [5.2, 16], [3, 16], [3, 15], [3.5, 15], [3.5, 14.5], [3, 14.5],
];
const WING_L: Polygon = [[0.5, 13], [2, 12], [2, 16], [0.5, 16]];
const WING_R: Polygon = [[10, 12], [11.5, 13], [11.5, 16], [10, 16]];
const house = place(HOUSE, [6, 13], [3, 16], [3, 9]);
const wingL = place(WING_L, [1.5, 15], [2, 16], [3, 9]);
const wingR = place(WING_R, [10.5, 15], [10, 16], [9, 9]);

export const chapter9Levels: LevelDef[] = [
  /* 81 · Gable End: the board sits off-centre, so slide it onto the mirror first and one stroke cuts
     both eaves. (A stroke that stops short works too: a reflection only cuts what it fully crosses.) */
  {
    id: 'c9-gable',
    name: 'Gable End',
    difficulty: 6,
    objective: 'Cut a gable end with both roof slopes the same.',
    hint: 'Every cut is copied across the dashed mirror line. Centre the board on the mirror, then saw one corner off and its reflection takes the other.',
    plank: { shape: [[3, 12], [11, 12], [11, 16], [3, 16]], material: 'pine' },
    mirror: { x: 6 },
    target: [[[2, 5], [4, 3], [8, 3], [10, 5], [10, 7], [2, 7]]],
    parCuts: 2,
    solution: [
      { type: 'move', pick: [7, 14], anchor: [3, 12], to: [2, 12] },
      { type: 'cut', from: [1.5, 14.5], to: [4.5, 11.5] },
      { type: 'move', pick: [7, 14], anchor: [3, 16], to: [2, 7] },
    ],
  },
  {
    id: 'c9-stop-block',
    name: 'Stop Block',
    difficulty: 6.5,
    objective: 'Cut an octagon: all four corners off a square.',
    hint: 'Saw across the top-left corner and the mirror trims the top-right too. Do the same at the bottom: two strokes, four corners.',
    plank: { shape: rect(3, 11, 6, 6), material: 'oak' },
    mirror: { x: 6 },
    target: [octagon.poly],
    parCuts: 4,
    solution: [
      { type: 'cut', from: [2.5, 13], to: [5, 10.5] },
      { type: 'cut', from: [2.5, 15], to: [5, 17.5] },
      octagon.step,
    ],
  },
  {
    id: 'c9-twin-boards',
    name: 'Twin Boards',
    difficulty: 7,
    objective: 'Trim both boards at once, then butt them together into a waisted panel.',
    hint: 'The boards are mirror images. Saw the inner corners off the left board and the mirror trims the right board the same way. Do it top and bottom, then push them together.',
    plank: { shape: rect(1, 12, 4, 4), material: 'walnut' },
    extraPlanks: [{ shape: rect(7, 12, 4, 4), material: 'walnut' }],
    mirror: { x: 6 },
    target: [twinL.poly, twinR.poly],
    parCuts: 4,
    solution: [
      { type: 'cut', from: [3.5, 11.5], to: [5.5, 13.5] },
      { type: 'cut', from: [5.5, 14.5], to: [3.5, 16.5] },
      twinL.step,
      twinR.step,
    ],
  },
  {
    id: 'c9-lean-to',
    name: 'Lean-To',
    difficulty: 7,
    objective: 'Cut a lopsided shed roof. Only the left side of the board gets cut.',
    hint: 'A reflection that lands on wood is an extra cut. Slide the board left, clear of the mirror, before you saw: the reflections then land on bare bench.',
    plank: { shape: rect(3.5, 13, 5, 3), material: 'pine' },
    mirror: { x: 6 },
    target: [lean.poly],
    parCuts: 2,
    solution: [
      { type: 'move', pick: [6, 14.5], anchor: [3.5, 13], to: [0.5, 13] },
      { type: 'cut', from: [0.3, 14.65], to: [2.7, 12.85] },
      { type: 'cut', from: [5.7, 13.8], to: [3.3, 16.2] },
      lean.step,
    ],
  },
  {
    id: 'c9-pyramid',
    name: 'Pyramid',
    difficulty: 7.5,
    objective: 'Turn a square into four triangles and stack them into one big triangle.',
    hint: 'The mirror line runs through the middle of the board. One diagonal stroke and its reflection make an X. Stand the side triangles on their points and fill in the pyramid.',
    plank: { shape: rect(3.5, 11.5, 5, 5), material: 'oak' },
    mirror: { y: 14 },
    target: [triB.poly, triL.poly, triR.poly, triT.poly],
    parCuts: 3,
    solution: [{ type: 'cut', from: [3.2, 11.2], to: [8.8, 16.8] }, triB.step, triL.step, triR.step, triT.step],
  },
  {
    id: 'c9-barrel-plate',
    name: 'Barrel Plate',
    difficulty: 8,
    objective: 'Round all four corners with the jigsaw.',
    hint: 'The jigsaw is mirrored too. Draw one curve across the top-left corner and the right corner follows. Then do the bottom.',
    plank: { shape: rect(3, 12, 6, 5), material: 'walnut' },
    mirror: { x: 6 },
    target: [barrel.poly],
    parCuts: 4,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: SHOULDER_TOP },
      { type: 'jigsaw', path: SHOULDER_BOTTOM },
      barrel.step,
    ],
  },
  {
    id: 'c9-rook',
    name: 'Rook',
    difficulty: 8,
    objective: 'Trim the sides, then chisel the battlements and a doorway.',
    hint: 'One stroke trims both sides. The chisel is not mirrored: tap each notch yourself. Two notches on top, two side by side at the bottom for the door.',
    plank: { shape: rect(3, 12, 6, 5), material: 'oak' },
    mirror: { x: 6 },
    target: [rook.poly],
    parCuts: 6,
    tools: ['chisel'],
    solution: [
      { type: 'cut', from: [3.5, 11.6], to: [3.5, 17.4] },
      { type: 'chisel', at: [4.75, 12] },
      { type: 'chisel', at: [7.25, 12] },
      { type: 'chisel', at: [5.75, 17] },
      { type: 'chisel', at: [6.25, 17] },
      rook.step,
    ],
  },
  {
    id: 'c9-hex-plate',
    name: 'Hex Plate',
    difficulty: 8.5,
    objective: 'Make a hexagon from two boards in just four cuts.',
    hint: 'Glue the boards first: a glued block is one piece, so each stroke splits it once, not twice. Two strokes, each mirrored, trim all four corners.',
    plank: { shape: rect(2, 12, 8, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(2, 14, 8, 2), material: 'pine' }],
    mirror: { x: 6 },
    target: [hex.poly],
    parCuts: 4,
    tools: ['glue'],
    solution: [
      { type: 'glue', a: [6, 13], b: [6, 15] },
      { type: 'cut', from: [1.7, 14.3], to: [4.3, 11.7] },
      { type: 'cut', from: [1.7, 13.7], to: [4.3, 16.3] },
      hex.step,
    ],
  },
  {
    id: 'c9-heart-plaque',
    name: 'Heart Plaque',
    difficulty: 9,
    objective: 'Cut a heart: a point at the bottom, a notch at the top and round shoulders.',
    hint: 'Saw the bottom corners off for the point. Draw the V notch down from the top: its reflection falls on its own line. Then jigsaw the round shoulders.',
    plank: { shape: rect(3, 11, 6, 6), material: 'walnut' },
    mirror: { x: 6 },
    target: [heart.poly],
    parCuts: 5,
    tools: ['jigsaw'],
    solution: [
      { type: 'cut', from: [2.7, 13.7], to: [6.3, 17.3] },
      { type: 'jigsaw', path: [[5, 10], [6, 12], [7, 10]] },
      { type: 'jigsaw', path: [[2.5, 14], [3.5, 12], [4, 11.5], [5.6, 10.7]] },
      heart.step,
    ],
  },
  {
    id: 'c9-boss',
    name: 'Mirror Manor',
    difficulty: 9.5,
    objective: 'Build the manor: a gabled house with a doorway and two vents, and a wing on each side.',
    hint: 'Glue the two boards, then saw the gable: one stroke, two roof slopes. Jigsaw the doorway, and chisel a vent in each side yourself. One stroke on the left wing trims the right wing too.',
    plank: { shape: rect(3, 12, 6, 2), material: 'oak' },
    extraPlanks: [
      { shape: rect(3, 14, 6, 2), material: 'oak' },
      { shape: rect(0.5, 12, 1.5, 4), material: 'oak' },
      { shape: rect(10, 12, 1.5, 4), material: 'oak' },
    ],
    mirror: { x: 6 },
    target: [house.poly, wingL.poly, wingR.poly],
    parCuts: 7,
    tools: ['glue', 'jigsaw', 'chisel'],
    solution: [
      { type: 'glue', a: [6, 13], b: [6, 15] },
      { type: 'cut', from: [2.7, 13.68], to: [5.8, 11.82] },
      { type: 'jigsaw', path: DOOR },
      { type: 'cut', from: [0.2, 13.2], to: [2.3, 11.8] },
      { type: 'chisel', at: [3, 14.75] },
      { type: 'chisel', at: [9, 14.75] },
      house.step,
      wingL.step,
      wingR.step,
    ],
  },
];
