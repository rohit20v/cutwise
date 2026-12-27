import type { LevelDef } from '../levelTypes';

/*
 * Chapter 12 · Warped Wood: boards spring when a cut releases them. Campaign slots 111–120; the last
 * level is the boss `c12-boss`.
 */

export const chapter12Levels: LevelDef[] = [
  /* 111 · Spring Back: two 2-wide end cuts; each end is the smaller part, springs a quarter turn and
     lies flat as a 3 × 2 block for the base. */
  {
    id: 'c12-spring-back',
    name: 'Spring Back',
    difficulty: 6,
    objective: 'Build the step: a block on top of a wide base.',
    hint: 'Warped boards can’t be turned by hand. When a cut frees a piece, the smaller part springs a quarter turn, so stand-up ends become lying-down blocks.',
    plank: { shape: [[2, 12], [10, 12], [10, 15], [2, 15]], material: 'oak' },
    warp: { angle: 90 },
    target: [[[4, 2], [8, 2], [8, 5], [9, 5], [9, 7], [3, 7], [3, 5], [4, 5]]],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [8, 11.5], to: [8, 15.5] },
      { type: 'cut', from: [4, 11.5], to: [4, 15.5] },
      { type: 'move', pick: [6, 13.5], anchor: [4, 12], to: [4, 2] },
      { type: 'move', pick: [9, 13.5], rotate: 90, anchor: [8, 15], to: [3, 5] },
      { type: 'move', pick: [3, 13.5], rotate: 90, anchor: [2, 15], to: [6, 5] },
    ],
  },
];
