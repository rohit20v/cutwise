import type { LevelDef } from '../levelTypes';

/*
 * Chapter 9 · Mirror Shop: every cut is mirrored across the mirror line. Campaign slots 81–90; the
 * last level is the boss `c9-boss`.
 */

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
];
