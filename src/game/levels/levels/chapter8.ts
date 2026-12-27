import type { LevelDef } from '../levelTypes';
import { logPolygon } from '../logShapes';

/*
 * Chapter 8 · The Lathe: round stock on a spindle, fixed saw lines, turn the stock in steps. Campaign
 * slots 71–80; the last level is the boss `c8-boss`.
 *
 * Round blanks are 24-gons (logShapes), so turning by multiples of 15° keeps rim vertices on rim
 * vertices. A saw line at distance d from the centre shaves a facet; one through the centre slices wedges.
 */

/* 71 · Squaring the Blank: radius 2√2 with the saw 2 above the centre, so four 90° facets meet on rim
   vertices and leave a 4 × 4 square. */
const SQ_C: [number, number] = [6, 12.5];

export const chapter8Levels: LevelDef[] = [
  {
    id: 'c8-squaring',
    name: 'Squaring the Blank',
    difficulty: 6,
    objective: 'Turn the round blank into a square, then lift it onto the outline.',
    hint: 'The lathe saw only cuts along its fixed line. Cut, Turn a quarter, Cut again: four facets make a square. Moving a piece takes it off the lathe.',
    plank: { shape: logPolygon(SQ_C[0], SQ_C[1], 2 * Math.SQRT2), material: 'walnut' },
    lathe: { centre: SQ_C, step: 90, saw: [[[2.5, 10.5], [9.5, 10.5]]] },
    target: [[[4, 2], [8, 2], [8, 6], [4, 6]]],
    parCuts: 4,
    solution: [
      { type: 'lathe-cut' },
      { type: 'turn' },
      { type: 'lathe-cut' },
      { type: 'turn' },
      { type: 'lathe-cut' },
      { type: 'turn' },
      { type: 'lathe-cut' },
      { type: 'move', pick: SQ_C, anchor: SQ_C, to: [6, 4] },
    ],
  },
];
