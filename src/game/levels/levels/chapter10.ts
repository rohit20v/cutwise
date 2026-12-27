import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import type { LevelDef } from '../levelTypes';

/*
 * Chapter 10 · Night Shift: the target is dark except under the lamp. Campaign slots 91–100; the last
 * level is the boss `c10-boss`.
 * `night.preview` / `night.lamp` shrink through the chapter; shapes rely on features you can count and say
 * aloud (steps, notches, towers), never pixel-hunting.
 */

/** Knot outline: a 12-sided oval. */
function knot(cx: number, cy: number, rx: number, ry: number): Polygon {
  return Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

export const chapter10Levels: LevelDef[] = [
  /* 91 · T-Square: halve the board lengthwise; one strip is the head, the other halves into the stem. */
  {
    id: 'c10-t-square',
    name: 'T-Square',
    difficulty: 6,
    objective: 'Study the outline: the lights go down in a moment.',
    hint: 'The lamp follows your finger and shows the outline under it. It is a T: a long bar on top of a square stem.',
    plank: { shape: [[2, 12], [10, 12], [10, 16], [2, 16]], material: 'oak' },
    night: { preview: 3, lamp: 1.75 },
    target: [[[2, 2], [10, 2], [10, 4], [8, 4], [8, 8], [4, 8], [4, 4], [2, 4]]],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [1.5, 14], to: [10.5, 14] },
      { type: 'move', pick: [6, 13], anchor: [2, 12], to: [2, 2] },
      { type: 'cut', from: [6, 13.5], to: [6, 16.5] },
      { type: 'move', pick: [4, 15], anchor: [2, 14], to: [4, 4] },
      { type: 'move', pick: [8, 15], anchor: [6, 14], to: [4, 6] },
    ],
  },

  /* 92 · Three Steps: one upright board sawn into columns of height 1, 2 and 3. */
  {
    id: 'c10-three-steps',
    name: 'Three Steps',
    difficulty: 6.5,
    objective: 'Count the steps before the lights go out, then build them in the dark.',
    hint: 'Three columns, each one square taller than the last, tallest on the right. Saw one off the top, then another.',
    plank: { shape: rect(5, 12, 2, 6), material: 'oak' },
    night: { preview: 3, lamp: 1.75 },
    target: [rect(3, 7, 2, 1), rect(5, 6, 2, 2), rect(7, 5, 2, 3)],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [4.5, 13], to: [7.5, 13] },
      { type: 'cut', from: [4.5, 15], to: [7.5, 15] },
      { type: 'move', pick: [6, 12.5], anchor: [5, 12], to: [3, 7] },
      { type: 'move', pick: [6, 14], anchor: [5, 13], to: [5, 6] },
      { type: 'move', pick: [6, 16.5], anchor: [5, 15], to: [7, 5] },
    ],
  },

  /* 93 · Leaning Beam: one diagonal, and the corner piece slides to the far end. */
  {
    id: 'c10-leaning-beam',
    name: 'Leaning Beam',
    difficulty: 7,
    objective: 'Remember which way it leans, then slide the beam into place in the dark.',
    hint: 'A slanted beam: the top is shifted right of the bottom. One diagonal saw cut, then the corner triangle slides across to the other end.',
    plank: { shape: rect(2, 13, 6, 3), material: 'walnut' },
    night: { preview: 3, lamp: 1.6 },
    target: [[[2, 7], [5, 4], [11, 4], [8, 7]]],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [1.5, 16.5], to: [5.5, 12.5] },
      { type: 'move', pick: [6, 15], anchor: [2, 16], to: [2, 7] },
      { type: 'move', pick: [2.5, 13.7], anchor: [2, 13], to: [8, 4] },
    ],
  },

  /* 94 · Rampart: four chisel notches along the top of a wall. */
  {
    id: 'c10-rampart',
    name: 'Rampart',
    difficulty: 7.5,
    objective: 'Count the notches on top of the wall, and where they sit.',
    hint: 'Four notches, in two pairs, the same distance in from each end. Tap each one with the chisel on the top edge, then lift the wall into place.',
    plank: { shape: rect(3, 13, 6, 2), material: 'oak' },
    night: { preview: 2.5, lamp: 1.5 },
    target: [
      [[3, 3], [3.5, 3], [3.5, 3.5], [4, 3.5], [4, 3], [5, 3], [5, 3.5], [5.5, 3.5], [5.5, 3], [6.5, 3], [6.5, 3.5], [7, 3.5], [7, 3], [8, 3], [8, 3.5], [8.5, 3.5], [8.5, 3], [9, 3], [9, 5], [3, 5]],
    ],
    parCuts: 4,
    tools: ['chisel'],
    solution: [
      { type: 'chisel', at: [3.75, 13] },
      { type: 'chisel', at: [5.25, 13] },
      { type: 'chisel', at: [6.75, 13] },
      { type: 'chisel', at: [8.25, 13] },
      { type: 'move', pick: [6, 14], anchor: [3, 13], to: [3, 3] },
    ],
  },

  /* 95 · Dip Fence: vertical-grain pickets, tall–short–tall. */
  {
    id: 'c10-dip-fence',
    name: 'Dip Fence',
    difficulty: 8,
    objective: 'Remember the heights of the pickets and the gaps between them.',
    hint: 'Three pickets with a gap between each: tall, short, tall. Grain runs up and down, so stand every board upright.',
    plank: { shape: rect(1, 14, 8, 2), material: 'oak' },
    night: { preview: 2.5, lamp: 1.5 },
    target: [rect(2, 5, 2, 3), rect(5, 6, 2, 2), rect(8, 5, 2, 3)],
    grain: 'vertical',
    parCuts: 2,
    solution: [
      { type: 'cut', from: [4, 13.5], to: [4, 16.5] },
      { type: 'cut', from: [6, 13.5], to: [6, 16.5] },
      { type: 'move', pick: [2.5, 15], rotate: 90, anchor: [1, 16], to: [2, 5] },
      { type: 'move', pick: [5, 15], rotate: 90, anchor: [4, 16], to: [5, 6] },
      { type: 'move', pick: [7.5, 15], rotate: 90, anchor: [6, 16], to: [8, 5] },
    ],
  },

  /* 96 · Pyramid Stack: two boards, widths 6 / 4 / 2. */
  {
    id: 'c10-pyramid',
    name: 'Pyramid Stack',
    difficulty: 8,
    objective: 'Three layers, each narrower than the one below. Remember the widths.',
    hint: 'The wide board is the base as it is. Saw the other board into a layer of four and a layer of two, and stack them in the middle.',
    plank: { shape: rect(1, 16, 6, 2), material: 'pine' },
    extraPlanks: [{ shape: rect(1, 13, 6, 2), material: 'pine' }],
    night: { preview: 2.5, lamp: 1.4 },
    target: [rect(3, 6, 6, 2), rect(4, 4, 4, 2), rect(5, 2, 2, 2)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [5, 12.5], to: [5, 15.5] },
      { type: 'move', pick: [2, 17], anchor: [1, 16], to: [3, 6] },
      { type: 'move', pick: [2, 14], anchor: [1, 13], to: [4, 4] },
      { type: 'move', pick: [6, 14], anchor: [5, 13], to: [5, 2] },
    ],
  },

  /* 97 · Arrowhead: a diagonal cut, one half flipped over to mirror the other. */
  {
    id: 'c10-arrowhead',
    name: 'Arrowhead',
    difficulty: 8.5,
    objective: 'Remember which way the arrow points. This board is finished on both sides.',
    hint: 'An arrow pointing left, its blunt end on the right. Saw the board corner to corner; one half must be flipped over to mirror the other.',
    plank: { shape: rect(3, 13, 6, 2), material: 'walnut' },
    night: { preview: 2, lamp: 1.4 },
    target: [[[3, 7], [9, 5], [9, 9]]],
    flippable: true,
    parCuts: 1,
    solution: [
      { type: 'cut', from: [0, 12], to: [12, 16] },
      { type: 'move', pick: [7, 13.5], anchor: [3, 13], to: [3, 7] },
      { type: 'move', pick: [4, 14.5], flip: true, anchor: [3, 15], to: [9, 7] },
    ],
  },

  /* 98 · Stone and Bowl: a jigsaw pocket; the stone floats above the bowl. */
  {
    id: 'c10-stone-bowl',
    name: 'Stone and Bowl',
    difficulty: 9,
    objective: 'A bowl, and a stone above it. Remember the bowl’s rim and the stone’s shape.',
    hint: 'Jigsaw a round-bottomed pocket from the top edge back out to the top edge. The pocket is the stone: lift it high above the bowl, and the bowl up to the top shelf.',
    plank: { shape: rect(2, 13, 8, 3), material: 'oak' },
    night: { preview: 2, lamp: 1.3 },
    target: [
      [[2, 4], [4, 4], [4, 5.5], [5, 6.5], [7, 6.5], [8, 5.5], [8, 4], [10, 4], [10, 7], [2, 7]],
      [[4, 1], [8, 1], [8, 2.5], [7, 3.5], [5, 3.5], [4, 2.5]],
    ],
    parCuts: 1,
    tools: ['jigsaw'],
    solution: [
      { type: 'jigsaw', path: [[4, 12.6], [4, 14.5], [5, 15.5], [7, 15.5], [8, 14.5], [8, 12.6]] },
      { type: 'move', pick: [3, 14.5], anchor: [2, 13], to: [2, 4] },
      { type: 'move', pick: [6, 14], anchor: [4, 13], to: [4, 1] },
    ],
  },

  /* 99 · Picture Frame: knotty ends sawn off, strips cut from two rows. */
  {
    id: 'c10-frame',
    name: 'Picture Frame',
    difficulty: 9,
    objective: 'A frame with a window: remember how wide the opening is. No knot may show.',
    hint: 'Saw off both knotty ends, lift the clear board away, then slice it into two long rows and cut each row 6 and 3. The long strips are the top and bottom, the short ones stand up as the sides.',
    plank: { shape: rect(1, 13, 11, 2), material: 'pine' },
    knots: [knot(1.5, 13.6, 0.4, 0.3), knot(11.5, 14.4, 0.4, 0.3)],
    night: { preview: 2, lamp: 1.25 },
    target: [rect(3, 2, 6, 1), rect(3, 6, 6, 1), rect(3, 3, 1, 3), rect(8, 3, 1, 3)],
    parCuts: 5,
    solution: [
      { type: 'cut', from: [2, 12.5], to: [2, 15.5] },
      { type: 'cut', from: [11, 12.5], to: [11, 15.5] },
      { type: 'move', pick: [6, 14], anchor: [2, 13], to: [2, 9] },
      { type: 'cut', from: [1.5, 10], to: [11.5, 10] },
      { type: 'cut', from: [8, 8.5], to: [8, 11.5] },
      { type: 'move', pick: [4, 13.5], anchor: [2, 13], to: [3, 2] },
      { type: 'move', pick: [4, 14.5], anchor: [2, 14], to: [3, 6] },
      { type: 'move', pick: [9.5, 13.5], rotate: 90, anchor: [8, 14], to: [3, 3] },
      { type: 'move', pick: [9.5, 14.5], rotate: 90, anchor: [8, 15], to: [8, 3] },
    ],
  },

  /* 100 · Night Watch (boss): a castle wall: knotty ends, a jigsaw gate, two chisel notches, two towers. */
  {
    id: 'c10-boss',
    name: 'The Night Watch',
    difficulty: 10,
    objective: 'Build the castle: two towers, a notched wall and an arched gate. No knot may show.',
    hint: 'Towers at both ends, two notches between them, a round gate in the middle. Saw the knotty ends off the wall, chisel the notches, jigsaw the gate from the bottom edge, and cut the walnut board in half for the towers.',
    plank: { shape: rect(1, 13, 10, 3), material: 'pine' },
    extraPlanks: [{ shape: rect(1, 9.5, 4, 3), material: 'walnut' }],
    knots: [knot(1.5, 14.3, 0.4, 0.3), knot(10.5, 14.7, 0.4, 0.3)],
    night: { preview: 2, lamp: 1 },
    target: [
      rect(2, 2, 2, 3),
      rect(8, 2, 2, 3),
      [[2, 5], [4.5, 5], [4.5, 5.5], [5, 5.5], [5, 5], [7, 5], [7, 5.5], [7.5, 5.5], [7.5, 5], [10, 5], [10, 8], [7, 8], [7, 7], [6.5, 6.5], [5.5, 6.5], [5, 7], [5, 8], [2, 8]],
    ],
    parCuts: 6,
    tools: ['chisel', 'jigsaw'],
    solution: [
      { type: 'cut', from: [2, 12.8], to: [2, 16.5] },
      { type: 'cut', from: [10, 12.8], to: [10, 16.5] },
      { type: 'chisel', at: [4.75, 13] },
      { type: 'chisel', at: [7.25, 13] },
      { type: 'jigsaw', path: [[5, 16.4], [5, 15], [5.5, 14.5], [6.5, 14.5], [7, 15], [7, 16.4]] },
      { type: 'cut', from: [3, 9], to: [3, 12.8] },
      { type: 'move', pick: [3, 14], anchor: [2, 13], to: [2, 5] },
      { type: 'move', pick: [2, 11], anchor: [1, 9.5], to: [2, 2] },
      { type: 'move', pick: [4, 11], anchor: [3, 9.5], to: [8, 2] },
    ],
  },
];
