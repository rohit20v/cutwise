import type { Point } from '../../geometry/types';
import type { LevelDef, SolutionStep } from '../levelTypes';
import { logArc, logPolygon, logSegment, logVertex, logWedge } from '../logShapes';

/*
 * Every log sits at the same spot on the bench; targets live in the upper half. Plank and
 * target are always built from the same radius, so any piece turned by a multiple of 15°
 * lands rim-vertex on rim-vertex.
 */
const LX = 6;
const LY = 13.5;
const HEART: Point = [LX, LY];
/** Rim vertex k of the bench log with radius r (fractional k / smaller r: handy pick points). */
const rim = (r: number, k: number): Point => logVertex(LX, LY, r, k);

/** Saw stroke along a→b, extended `ea` before a and `eb` beyond b. */
function saw(a: Point, b: Point, ea = 0.5, eb = 0.5): SolutionStep {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / d;
  const uy = (b[1] - a[1]) / d;
  return { type: 'cut', from: [a[0] - ux * ea, a[1] - uy * ea], to: [b[0] + ux * eb, b[1] + uy * eb] };
}

/** Moves the piece containing `pick`, turned by `rotate`, so the log's heart lands on `to`. */
const heartTo = (pick: Point, rotate: number, to: Point): SolutionStep => ({
  type: 'move',
  pick,
  rotate,
  anchor: HEART,
  to,
});

/**
 * Reuleaux triangle of width r whose 60° wedge spans rim indices i..i+4 around apex A, the
 * other two arcs centred on the far corners. Placed by its centroid g.
 */
function reuleaux(g: Point, r: number, i: number): { apex: Point; b: Point; c: Point; shape: Point[] } {
  const apex = logVertex(g[0], g[1], -r / Math.sqrt(3), i + 2);
  const b = logVertex(apex[0], apex[1], r, i);
  const c = logVertex(apex[0], apex[1], r, i + 4);
  const shape = [
    ...logArc(apex[0], apex[1], r, i, i + 4),
    ...logArc(b[0], b[1], r, i + 9, i + 12),
    ...logArc(c[0], c[1], r, i + 17, i + 19),
  ];
  return { apex, b, c, shape };
}

// Leaf: two 120° segments chord-to-chord, the whole leaf tilted 45°.
const LEAF_MID: Point = [6, 4.75];
const LEAF_UP = logVertex(LEAF_MID[0], LEAF_MID[1], 1.5, 9);
const LEAF_DOWN = logVertex(LEAF_UP[0], LEAF_UP[1], 3, 21);

// Mushroom: r·cos45° = 2.5, so the stem's straight sides sit on the 0.5 grid.
const MUSH_R = 2.5 * Math.SQRT2;
const MUSH: Point = [6, 4.5];

// Exploded pie chart: slices 0..3, 3..9, 9..15, 15..24, each nudged out along its bisector.
const PIE: Point = [6, 4.75];
const PIE_GAP = 0.45;
const PIE_SLICES: [number, number][] = [
  [0, 3],
  [3, 9],
  [9, 15],
  [15, 24],
];
const pieCentre = ([a, b]: [number, number]): Point => logVertex(PIE[0], PIE[1], PIE_GAP, (a + b) / 2);

/*
 * Levels sawn along 60° lines use radii where r·sin60° lands (to 1e-9) on the 1e-6 grid the
 * cut rules round strokes to, so rim vertices 0, 4, 8, … are exact and rim-to-rim strokes hit
 * them dead on. (3.004592·√3/2 ≈ 2.602053, 3.469404·√3/2 ≈ 3.004592.)
 */
const SIXTY_R = 3.004592;
const PICK_R = 3.469404;

// Sawtooth: six 60° slices, alternately hanging down and standing up.
const TOOTH_TOP: Point[] = [0, 1, 2].map((k) => [2.5 + SIXTY_R * k, 3.5] as Point);
const TOOTH_LOW: Point[] = TOOTH_TOP.map((p) => logVertex(p[0], p[1], SIXTY_R, 4));

const ROLLER = reuleaux([6, 4.75], PICK_R, 4);
const PICK_A = reuleaux([3.5, 4.75], PICK_R, 4);
const PICK_B = reuleaux([8.5, 4.75], PICK_R, 14);

/** Round-log track (its own chapter, unlocked after main level 10). Array order = track order. */
export const logLevels: LevelDef[] = [
  // ---------------------------------------------------------------- log 1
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
  // ---------------------------------------------------------------- log 2
  {
    id: 'log-missing-slice',
    name: 'Missing Slice',
    difficulty: 3,
    objective: 'Somebody already had a quarter. Make the rest.',
    hint: 'A line through the heart runs rim to rim — but a stroke that stops at the heart only cuts the piece it crossed.',
    plank: { shape: logPolygon(6, 13.5, 3), material: 'log' },
    target: [logWedge(6, 4.75, 3, 3, 21)],
    parCuts: 2,
    solution: [
      saw(rim(3, 12), rim(3, 0)),
      saw(rim(3, 6), HEART, 0.5, 0),
      heartTo([6, 12], 315, [6, 4.75]),
      heartTo(rim(1.5, 9), 315, [6, 4.75]),
    ],
  },
  // ---------------------------------------------------------------- log 3
  {
    id: 'log-star-window',
    name: 'Star Window',
    difficulty: 3.5,
    objective: 'Frame a four-pointed star window.',
    hint: 'Each corner of the frame is a quarter of the log. Two cuts cross at the heart; the second one runs through both halves.',
    plank: { shape: logPolygon(6, 13.5, 3), material: 'log' },
    target: [
      logWedge(3, 1.5, 3, 0, 6),
      logWedge(9, 1.5, 3, 6, 12),
      logWedge(9, 7.5, 3, 12, 18),
      logWedge(3, 7.5, 3, 18, 24),
    ],
    parCuts: 3,
    solution: [
      saw(rim(3, 12), rim(3, 0)),
      saw(rim(3, 18), rim(3, 6)),
      heartTo(rim(1.5, 3), 0, [3, 1.5]),
      heartTo(rim(1.5, 9), 0, [9, 1.5]),
      heartTo(rim(1.5, 15), 0, [9, 7.5]),
      heartTo(rim(1.5, 21), 0, [3, 7.5]),
    ],
  },
  // ---------------------------------------------------------------- log 4
  {
    id: 'log-leaf',
    name: 'Leaf',
    difficulty: 4.5,
    objective: 'Two curved slabs, back to back, make a leaf.',
    hint: 'Each half of the leaf is a slab sawn off the rim. Both slabs must be exactly the same size, so their flat faces match.',
    plank: { shape: logPolygon(6, 13.5, 3), material: 'log' },
    target: [[...logArc(LEAF_UP[0], LEAF_UP[1], 3, 17, 1), ...logArc(LEAF_DOWN[0], LEAF_DOWN[1], 3, 6, 12)]],
    parCuts: 2,
    solution: [
      saw([3, 15], [9, 15]),
      saw([3, 12], [9, 12]),
      heartTo([6, 16], 45, LEAF_DOWN),
      heartTo([6, 11], 45, LEAF_UP),
    ],
  },
  // ---------------------------------------------------------------- log 5
  {
    id: 'log-mushroom',
    name: 'Toadstool',
    difficulty: 5,
    objective: 'A round cap on a stout stem.',
    hint: 'The cap is a whole half. The stem comes out of the other half, between two straight cuts.',
    plank: { shape: logPolygon(6, 13.5, MUSH_R), material: 'log' },
    target: [
      [
        ...logArc(MUSH[0], MUSH[1], MUSH_R, 12, 24),
        [8.5, 4.5],
        ...logArc(MUSH[0], MUSH[1], MUSH_R, 3, 9),
        [3.5, 4.5],
      ],
    ],
    parCuts: 3,
    solution: [
      saw([2.5, 13.5], [9.5, 13.5]),
      heartTo([6, 12], 0, MUSH),
      saw([8.5, 13], [8.5, 16.5]),
      saw([3.5, 13], [3.5, 16.5]),
      heartTo([6, 15], 0, MUSH),
    ],
  },
  // ---------------------------------------------------------------- log 6
  {
    id: 'log-pie-chart',
    name: 'Pie Chart',
    difficulty: 6,
    objective: 'Slice an exploded pie chart in just three cuts.',
    hint: 'Every line through the heart runs rim to rim, but it only has to cut the half that needs it. Look for slice edges that line up across the middle.',
    plank: { shape: logPolygon(6, 13.5, 3), material: 'log' },
    target: PIE_SLICES.map((s) => logWedge(...pieCentre(s), 3, s[0], s[1])),
    parCuts: 3,
    solution: [
      saw([2.5, 10], [9.5, 17]),
      saw([9.5, 13.5], HEART, 0, 0),
      saw([2.5, 17], HEART, 0, 0),
      ...PIE_SLICES.map((s) => heartTo(rim(1.8, (s[0] + s[1]) / 2), 0, pieCentre(s))),
    ],
  },
  // ---------------------------------------------------------------- log 7
  {
    id: 'log-notch',
    name: 'Heart Notch',
    difficulty: 6.5,
    objective: 'This log already has one flat face. Make it round again, with a square notch.',
    hint: 'The notch has to go where the flat face is. A saw line through the heart cuts all the way across, so make the half you lose part of the answer.',
    plank: { shape: logSegment(6, 13.5, 3, 9, 3), material: 'log' },
    target: [logWedge(6, 4.75, 3, 18, 12)],
    parCuts: 2,
    solution: [
      saw([2.5, 10], [9.5, 17]),
      saw([2.5, 17], HEART, 0, 0),
      heartTo([7, 12], 135, [6, 4.75]),
      heartTo(rim(1.8, 12), 135, [6, 4.75]),
    ],
  },
  // ---------------------------------------------------------------- log 8
  {
    id: 'log-sawtooth',
    name: 'Sawtooth',
    difficulty: 7.5,
    objective: 'Six equal slices, teeth up and down, in a single row.',
    hint: 'Three lines through the heart make six slices. After the first cut, each new line crosses both halves — plan for that.',
    plank: { shape: logPolygon(6, 13.5, SIXTY_R), material: 'log' },
    target: [
      ...TOOTH_TOP.map((p) => logWedge(p[0], p[1], SIXTY_R, 4, 8)),
      ...TOOTH_LOW.map((p) => logWedge(p[0], p[1], SIXTY_R, 16, 20)),
    ],
    parCuts: 5,
    solution: [
      saw([2.5, 13.5], [9.5, 13.5]),
      saw(rim(SIXTY_R, 16), rim(SIXTY_R, 4), 0, 0),
      saw(rim(SIXTY_R, 20), rim(SIXTY_R, 8), 0, 0),
      heartTo(rim(1.8, 6), 0, TOOTH_TOP[0]),
      heartTo(rim(1.8, 2), 60, TOOTH_TOP[1]),
      heartTo(rim(1.8, 10), 300, TOOTH_TOP[2]),
      heartTo(rim(1.8, 18), 0, TOOTH_LOW[0]),
      heartTo(rim(1.8, 14), 60, TOOTH_LOW[1]),
      heartTo(rim(1.8, 22), 300, TOOTH_LOW[2]),
    ],
  },
  // ---------------------------------------------------------------- log 9
  {
    id: 'log-rolling-triangle',
    name: 'Rolling Triangle',
    difficulty: 8.5,
    objective: 'A triangle with curved sides — it rolls like a wheel.',
    hint: 'One side is the rim of a narrow slice. The other two are slabs off the rim, each as long as the slice is wide.',
    plank: { shape: logPolygon(6, 13.5, PICK_R), material: 'log' },
    target: [ROLLER.shape],
    parCuts: 4,
    solution: [
      saw(rim(PICK_R, 12), rim(PICK_R, 8), 0, 0),
      saw(rim(PICK_R, 20), rim(PICK_R, 16), 0, 0),
      saw([2, 13.5], [10, 13.5]),
      saw(rim(PICK_R, 4), HEART, 0, 0),
      heartTo(rim(2, 2), 60, ROLLER.apex),
      heartTo(rim(3.3, 10), 60, ROLLER.b),
      heartTo(rim(3.3, 18), 60, ROLLER.c),
    ],
  },
  // ---------------------------------------------------------------- log 10
  {
    id: 'log-guitar-picks',
    name: 'Guitar Picks',
    difficulty: 9.5,
    objective: 'Two rolling triangles from one log.',
    hint: 'Each pick is one narrow slice and two slabs, and the log has just enough rim for both. Saw the slabs first, then make sure no line through the heart cuts more than it must.',
    plank: { shape: logPolygon(6, 13.5, PICK_R), material: 'log' },
    target: [PICK_A.shape, PICK_B.shape],
    parCuts: 7,
    solution: [
      saw(rim(PICK_R, 4), rim(PICK_R, 8), 0, 0),
      saw(rim(PICK_R, 12), rim(PICK_R, 8), 0, 0),
      saw(rim(PICK_R, 16), rim(PICK_R, 20), 0, 0),
      saw(rim(PICK_R, 0), rim(PICK_R, 20), 0, 0),
      saw([2, 13.5], [10, 13.5]),
      saw(rim(PICK_R, 16), rim(PICK_R, 4), 0, 0),
      heartTo(rim(2, 2), 60, PICK_A.apex),
      heartTo(rim(3.3, 10), 60, PICK_A.b),
      heartTo(rim(3.3, 18), 60, PICK_A.c),
      heartTo(rim(2, 14), 30, PICK_B.apex),
      heartTo(rim(3.3, 22), 30, PICK_B.b),
      heartTo(rim(3.3, 6), 30, PICK_B.c),
    ],
  },
];
