import type { LevelDef } from '../levelTypes';
import { logPolygon, logWedge } from '../logShapes';

/** Round-log track (its own chapter, unlocked after main level 10). Array order = track order. */
export const logLevels: LevelDef[] = [
  {
    id: 'log-halves',
    name: 'Halves',
    difficulty: 2,
    objective: 'Split the log through its heart and make a wave.',
    hint: 'Saw straight across the middle, from rim to rim. One half is the crest, the other the trough.',
    plank: { shape: logPolygon(6, 13.5, 3), material: 'log' },
    target: [logWedge(3.5, 5, 3, 12, 24), logWedge(8.5, 5, 3, 0, 12)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [2.5, 13.5], to: [9.5, 13.5] },
      { type: 'move', pick: [6, 12], anchor: [6, 13.5], to: [3.5, 5] },
      { type: 'move', pick: [6, 15], anchor: [6, 13.5], to: [8.5, 5] },
    ],
  },
];
