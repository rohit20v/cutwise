import type { LevelDef } from '../levelTypes';

/*
 * Chapter 11 · Conveyor Line: untouched boards ride a moving belt. Campaign slots 101–110; the last
 * level is the boss `c11-boss`.
 */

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
];
