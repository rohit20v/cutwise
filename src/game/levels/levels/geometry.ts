import { rect } from '../../geometry/polygon';
import type { LevelDef } from '../levelTypes';

export const geometryLevels: LevelDef[] = [
  {
    id: 'triangle',
    name: 'Triangle',
    category: 'geometry',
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
    name: 'House',
    category: 'geometry',
    objective: 'Shape a house with a pointed roof.',
    hint: 'The roof is already inside the plank. Trim both top corners from the middle of the top edge.',
    plank: { shape: rect(4, 10, 4, 6), material: 'oak' },
    target: [
      [
        [4, 4],
        [6, 2],
        [8, 4],
        [8, 8],
        [4, 8],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [3.5, 12.5], to: [6.5, 9.5] },
      { type: 'cut', from: [5.5, 9.5], to: [8.5, 12.5] },
      { type: 'move', pick: [6, 14], anchor: [4, 16], to: [4, 8] },
    ],
  },
  {
    id: 'lean-to',
    name: 'Lean-to',
    category: 'geometry',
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
    category: 'geometry',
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
