import type { LevelDef } from '../levelTypes';

/*
 * Chapter 13 · Dovetail Dojo: dovetail chisel notches and interlocking joints. Campaign slots 121–130;
 * the last level is the boss `c13-boss`.
 *
 * A dovetail socket has a 0.5 mouth on the edge, is 0.5 deep and 0.75 wide at the bottom; its offcut is
 * a tail with the narrow end where the edge was.
 */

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
];
