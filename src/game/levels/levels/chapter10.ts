import type { LevelDef } from '../levelTypes';

/*
 * Chapter 10 · Night Shift: the target is dark except under the lamp. Campaign slots 91–100; the last
 * level is the boss `c10-boss`.
 */

export const chapter10Levels: LevelDef[] = [
  /* 91 · T-Square: halve the board lengthwise; one strip is the head, the other halves into the stem. */
  {
    id: 'c10-t-square',
    name: 'T-Square',
    difficulty: 6,
    objective: 'Remember the outline: the lights go down in a moment.',
    hint: 'The lamp follows your finger and shows the outline under it. It is a T: a long bar on top of a square stem.',
    plank: { shape: [[2, 12], [10, 12], [10, 16], [2, 16]], material: 'oak' },
    night: {},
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
];
