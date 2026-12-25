import { rect } from '../../geometry/polygon';
import type { LevelDef } from '../levelTypes';

/** Campaign slots 21–25: a breather after the first difficulty peak (difficulty 4–5). */
export const breatherLevels: LevelDef[] = [
  {
    id: 'kite',
    name: 'Kite',
    difficulty: 5,
    objective: 'Cut a kite out of the board, using every scrap.',
    hint: 'Cut a "V" up to the middle of the bottom edge. The two corner wedges become the top of the kite.',
    plank: { shape: rect(3, 13, 6, 4), material: 'pine' },
    target: [
      [
        [6, 1],
        [9, 5],
        [6, 9],
        [3, 5],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [2.25, 12], to: [6.75, 18] },
      { type: 'cut', from: [9.75, 12], to: [5.25, 18] },
      { type: 'move', pick: [6, 14], anchor: [3, 13], to: [3, 5] },
      { type: 'move', pick: [3.5, 16], anchor: [3, 17], to: [6, 5] },
      { type: 'move', pick: [8.5, 16], anchor: [9, 17], to: [6, 5] },
    ],
  },
  {
    id: 'ramp',
    name: 'Ramp',
    difficulty: 4.5,
    objective: 'Turn the long board into a garden ramp.',
    hint: 'One slanted cut. Turn the left piece upside down and set it on top of the other.',
    plank: { shape: rect(1, 15, 10, 2), material: 'oak' },
    target: [
      [
        [5, 3],
        [9, 3],
        [9, 7],
        [3, 7],
      ],
    ],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [6.5, 14], to: [4.5, 18] },
      { type: 'move', pick: [9, 16], anchor: [11, 17], to: [9, 7] },
      { type: 'move', pick: [2, 16], rotate: 180, anchor: [1, 15], to: [9, 5] },
    ],
  },
  {
    id: 'tea-tray',
    name: 'Tea Tray',
    difficulty: 4,
    objective: 'Make a flared tea tray from the plank.',
    hint: 'Slice off one end corner, then turn it to widen the other end.',
    plank: { shape: rect(2, 15, 8, 2), material: 'walnut' },
    target: [
      [
        [3, 3],
        [9, 3],
        [11, 5],
        [1, 5],
      ],
    ],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [4.5, 14.5], to: [1.5, 17.5] },
      { type: 'move', pick: [6, 16], anchor: [2, 17], to: [1, 5] },
      { type: 'move', pick: [2.5, 15.5], rotate: 270, anchor: [2, 15], to: [9, 5] },
    ],
  },
  {
    id: 'flag',
    name: 'Flag',
    difficulty: 4.5,
    objective: 'Raise a flag: a tall pole with a banner.',
    hint: 'Split the plank lengthwise. One strip stands up as the pole; halve the other for the banner.',
    plank: { shape: rect(1, 15, 8, 2), material: 'pine' },
    target: [
      [
        [4, 1],
        [9, 1],
        [9, 3],
        [5, 3],
        [5, 9],
        [4, 9],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [0.5, 16], to: [9.5, 16] },
      { type: 'cut', from: [5, 15.5], to: [5, 17.5] },
      { type: 'move', pick: [2, 15.5], rotate: 90, anchor: [1, 15], to: [5, 1] },
      { type: 'move', pick: [3, 16.5], anchor: [1, 16], to: [5, 1] },
      { type: 'move', pick: [7, 16.5], anchor: [5, 16], to: [5, 2] },
    ],
  },
  {
    id: 'arrow',
    name: 'Arrow',
    difficulty: 5,
    objective: 'Point the way: an arrow with a square shaft.',
    hint: 'Cut a "V" down from the middle of the top edge. The middle wedge is the head; stand the two corners together as the shaft.',
    plank: { shape: rect(3, 13, 6, 3), material: 'oak' },
    target: [
      [
        [6, 1.5],
        [9, 4.5],
        [7.5, 4.5],
        [7.5, 7.5],
        [4.5, 7.5],
        [4.5, 4.5],
        [3, 4.5],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [6.5, 12.5], to: [2.5, 16.5] },
      { type: 'cut', from: [5.5, 12.5], to: [9.5, 16.5] },
      { type: 'move', pick: [6, 15], anchor: [6, 13], to: [6, 1.5] },
      { type: 'move', pick: [3.5, 13.5], anchor: [3, 13], to: [4.5, 4.5] },
      { type: 'move', pick: [8.5, 13.5], rotate: 90, anchor: [9, 13], to: [7.5, 7.5] },
    ],
  },
];
