import { rect } from '../../geometry/polygon';
import type { LevelDef } from '../levelTypes';

export const advancedLevels: LevelDef[] = [
  {
    id: 'offcut',
    name: 'Offcut',
    category: 'advanced',
    objective: 'An odd offcut. Turn it into one long board.',
    hint: 'Cutting straight down leaves a square. Cut along the step instead.',
    plank: {
      shape: [
        [3, 11],
        [7, 11],
        [7, 13],
        [9, 13],
        [9, 15],
        [3, 15],
      ],
      material: 'pine',
    },
    target: [rect(1, 4, 10, 2)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [2, 13], to: [10, 13] },
      { type: 'move', pick: [6, 14], anchor: [3, 13], to: [1, 4] },
      { type: 'move', pick: [5, 12], anchor: [3, 11], to: [7, 4] },
    ],
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    category: 'advanced',
    objective: 'Make a hexagon. Leave nothing on the bench.',
    hint: 'Trim the two right-hand corners to a point. Together they make the left point.',
    plank: { shape: rect(2, 11, 6, 4), material: 'oak' },
    target: [
      [
        [2, 5],
        [4, 3],
        [8, 3],
        [10, 5],
        [8, 7],
        [4, 7],
      ],
    ],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [5.5, 10.5], to: [8.5, 13.5] },
      { type: 'cut', from: [8.5, 12.5], to: [5.5, 15.5] },
      { type: 'move', pick: [4, 13], anchor: [2, 11], to: [4, 3] },
      { type: 'move', pick: [7.5, 11.5], anchor: [8, 11], to: [4, 5] },
      { type: 'move', pick: [7.5, 14.5], anchor: [8, 15], to: [4, 5] },
    ],
  },
  {
    id: 'chevron',
    name: 'Chevron',
    category: 'advanced',
    objective: 'Flatten the chevron into a tray shape with one cut.',
    hint: 'A straight cut through a bent board can make three pieces. Try cutting across where the arms meet.',
    plank: {
      shape: [
        [2, 11],
        [4, 11],
        [6, 13],
        [8, 11],
        [10, 11],
        [6, 15],
      ],
      material: 'walnut',
    },
    target: [
      [
        [2, 3],
        [10, 3],
        [8, 5],
        [4, 5],
      ],
    ],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [1, 13], to: [11, 13] },
      { type: 'move', pick: [3.5, 12], anchor: [2, 11], to: [2, 3] },
      { type: 'move', pick: [8.5, 12], anchor: [10, 11], to: [10, 3] },
      { type: 'move', pick: [6, 14], anchor: [6, 15], to: [6, 5] },
    ],
  },
  {
    id: 'sawtooth',
    name: 'Sawtooth',
    category: 'advanced',
    objective: 'Four teeth from one square. Line them up.',
    hint: 'Cut both diagonals. Point the triangles alternately up and down.',
    plank: { shape: rect(4, 11, 4, 4), material: 'pine' },
    target: [
      [
        [1, 6],
        [3, 4],
        [11, 4],
        [9, 6],
      ],
    ],
    parCuts: 3,
    solution: [
      { type: 'cut', from: [3.5, 10.5], to: [8.5, 15.5] },
      { type: 'cut', from: [8.5, 10.5], to: [3.5, 15.5] },
      { type: 'move', pick: [6, 14.5], anchor: [4, 15], to: [1, 6] },
      { type: 'move', pick: [6, 11.5], anchor: [4, 11], to: [3, 4] },
      { type: 'move', pick: [4.5, 13], rotate: 270, anchor: [6, 13], to: [7, 4] },
      { type: 'move', pick: [7.5, 13], rotate: 270, anchor: [6, 13], to: [9, 6] },
    ],
  },
];
