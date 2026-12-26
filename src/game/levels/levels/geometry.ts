import { rect } from '../../geometry/polygon';
import type { LevelDef } from '../levelTypes';

export const geometryLevels: LevelDef[] = [
  {
    id: 'triangle',
    name: 'Triangle',
    difficulty: 3,
    objective: 'Turn the square into one big triangle.',
    hint: 'A diagonal cut gives two right triangles. Stand them back to back.',
    plank: { shape: rect(4, 11, 4, 4), material: 'walnut' },
    target: [
      [
        [2, 7],
        [10, 7],
        [6, 3],
      ],
    ],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [3, 10], to: [9, 16] },
      { type: 'move', pick: [7, 12], rotate: 90, anchor: [8, 11], to: [6, 7] },
      { type: 'move', pick: [5, 14], anchor: [4, 15], to: [6, 7] },
    ],
  },
  {
    id: 'house',
    name: 'Chimney Cottage',
    difficulty: 5,
    objective: 'Build the cottage with its chimney stack from one long board.',
    hint: 'The cottage walls are one block. Saw it off the end, then turn the offcut into the roof and the chimney top.',
    plank: { shape: rect(2, 13, 8, 3), material: 'oak' },
    target: [
      [
        [4, 8],
        [4, 4],
        [6, 4],
        [6, 5],
        [8, 3],
        [10, 5],
        [10, 8],
      ],
    ],
    parCuts: 3,
    solution: [
      { type: 'cut', from: [8, 12.5], to: [8, 16.5] },
      { type: 'move', pick: [5, 14.5], anchor: [2, 13], to: [4, 5] },
      { type: 'cut', from: [7.5, 16.5], to: [10.5, 13.5] },
      { type: 'move', pick: [9.5, 15.5], anchor: [10, 16], to: [8, 5] },
      { type: 'cut', from: [7.5, 14], to: [10.5, 14] },
      { type: 'move', pick: [9, 13.5], anchor: [8, 13], to: [4, 4] },
      { type: 'move', pick: [8.5, 14.5], rotate: 270, anchor: [8, 14], to: [8, 5] },
    ],
  },
  {
    id: 'lean-to',
    name: 'Lean-to',
    difficulty: 3.5,
    objective: 'Square up the leaning board into a rectangle.',
    hint: 'Cut straight down from the top-left corner and move the triangle to the other end.',
    plank: {
      shape: [
        [2, 15],
        [8, 15],
        [10, 12],
        [4, 12],
      ],
      material: 'pine',
    },
    target: [rect(3, 3, 6, 3)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [4, 11], to: [4, 16] },
      { type: 'move', pick: [6, 13.5], anchor: [4, 12], to: [3, 3] },
      { type: 'move', pick: [3.5, 14.5], anchor: [2, 15], to: [7, 6] },
    ],
  },
  {
    id: 'fold',
    name: 'Fold',
    difficulty: 6,
    objective: 'Rebuild the triangle as a flat rectangle.',
    hint: 'Cut across at half height. Split the small top triangle in two and turn each half around.',
    plank: {
      shape: [
        [3, 16],
        [9, 16],
        [6, 12],
      ],
      material: 'walnut',
    },
    target: [rect(3, 4, 6, 2)],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [2, 14], to: [10, 14] },
      { type: 'move', pick: [6, 15], anchor: [3, 16], to: [3, 6] },
      { type: 'cut', from: [6, 11], to: [6, 15] },
      { type: 'move', pick: [5.6, 13.5], rotate: 180, anchor: [6, 14], to: [3, 4] },
      { type: 'move', pick: [6.4, 13.5], rotate: 180, anchor: [6, 14], to: [9, 4] },
    ],
  },
];
