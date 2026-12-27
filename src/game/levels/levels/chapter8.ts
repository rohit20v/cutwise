import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';
import { logPolygon, logVertex } from '../logShapes';

/*
 * Chapter 8 · The Lathe: round stock on a spindle, fixed saw lines, turn the stock in steps. Campaign
 * slots 71–80; the last level is the boss `c8-boss`.
 *
 * Round blanks are 24-gons (logShapes), so turning by multiples of 15° keeps rim vertices on rim
 * vertices. A saw line at distance d from the centre shaves a facet; one through the centre slices wedges.
 */

/*
 * Authoring notes. Stock vertices are V(k) (angle 15·k°, clockwise on screen). After the stock has turned
 * clockwise by 15·s degrees a fixed line through V(a)–V(b) meets the plank along V(a−s)–V(b−s), which is how
 * each solution below was planned. The engine rounds saw strokes to 1e-6 in the stock's own frame, so a facet
 * line that runs exactly through rim vertices can miss or snap them after a turn: facet lines therefore sit
 * INSET inside their chord, and the few radii that look odd (3.002, 2.505) were picked so every cut keeps the
 * wood total within the level test's 5e-10. Targets are the pieces the intended solution produces: derived
 * with `place` where the cuts are exact, or the placed pieces themselves (literal polygons) where they are not.
 */

const centroidOf = (poly: Polygon): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];

/** A piece's shape (plank frame, convex) put at `to` by its `anchor` point, rotated to `rot`; the matching move step. */
function place(shape: Polygon, anchor: Point, to: Point, rot = 0): { poly: Polygon; step: SolutionStep } {
  const poly = transformPolygon(placeByAnchor(rot, anchor, to), shape);
  const step: SolutionStep = { type: 'move', pick: centroidOf(shape), anchor, to, ...(rot ? { rotate: rot } : {}) };
  return { poly, step };
}

/**
 * A fixed saw line through two rim points, stretched a little past them so it spans the whole stock. Given the
 * stock it sits INSET inside the chord (a facet); without it the line is exactly through the two points.
 */
const INSET = 0.004;
function line(a: Point, b: Point, round?: { c: Point }): [Point, Point] {
  let [ox, oy] = [0, 0];
  if (round) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = -(b[1] - a[1]) / len;
    let ny = (b[0] - a[0]) / len;
    if (nx * (round.c[0] - a[0]) + ny * (round.c[1] - a[1]) < 0) [nx, ny] = [-nx, -ny];
    [ox, oy] = [nx * INSET, ny * INSET];
  }
  const dx = (b[0] - a[0]) * 0.6;
  const dy = (b[1] - a[1]) * 0.6;
  return [[a[0] - dx + ox, a[1] - dy + oy], [b[0] + dx + ox, b[1] + dy + oy]];
}

/** Round stock of radius `r` at `c`: vertex lookup, rim arcs and wedges (plank frame). */
function stock(c: Point, r: number) {
  const v = (k: number): Point => logVertex(c[0], c[1], r, k);
  const arc = (from: number, to: number): Point[] => Array.from({ length: to - from + 1 }, (_, i) => v(from + i));
  return { c, v, arc, wedge: (from: number, to: number): Polygon => [c, ...arc(from, to)], poly: logPolygon(c[0], c[1], r) };
}

/**
 * A fixed line through the spindle centre, tilted a hair (`tilt` radians) so it never runs exactly through the rim corners the
 * facets leave behind: a cut that grazes a corner within rounding error would otherwise nudge it and shave off a speck of wood.
 */
const TILT = 4e-6;
function centreLine(c: Point, half: number, tilt: number): [Point, Point] {
  const dx = half * Math.cos(tilt);
  const dy = half * Math.sin(tilt);
  return [[c[0] - dx, c[1] - dy], [c[0] + dx, c[1] + dy]];
}

const press: SolutionStep = { type: 'lathe-cut' };
const turn = (times?: number): SolutionStep => (times ? { type: 'turn', times } : { type: 'turn' });

/* 71 · Squaring the Blank: radius 2√2 with the saw 2 above the centre, so four 90° facets meet on rim
   vertices and leave a 4 × 4 square. */
const SQ_C: [number, number] = [6, 12.5];

/* 72 · Three-Sided Blank: one line, step 120°. The facets meet on rim vertices 4, 12 and 20. */
const PR = 3.002;
const PN = stock([6, 13], PR);
const pennant = place([PN.v(4), PN.v(12), PN.v(20)], PN.v(12), [6, 2.5], 90);

/* 73 · Four Petals: a line through the centre and quarter turns leave four quarters, set at the corners of a 6 × 6 square. */
const PT = stock([6, 13], 3);
const petals = [
  place(PT.wedge(0, 6), PT.c, [3, 2]),
  place(PT.wedge(6, 12), PT.c, [9, 2]),
  place(PT.wedge(12, 18), PT.c, [9, 8]),
  place(PT.wedge(18, 24), PT.c, [3, 8]),
];

/* 74 · Half-Turn Brick: two lines (top and left) and a 180° step; the block's corners are rim vertices 14, 22, 2, 10. */
const BK = stock([6, 13], 3);
const brick = place([BK.v(14), BK.v(22), BK.v(2), BK.v(10)], BK.v(14), [8, 2], 90);

/* 75 · Twin Sails: the half lifted off after the first Cut is not cut again; the other half is split into two quarters. */
const SL = stock([6, 13], 3);
const hull = place(SL.wedge(12, 24), SL.c, [6, 5], 180);
const sailL = place(SL.wedge(0, 6), SL.c, [3, 5], 270);
const sailR = place(SL.wedge(6, 12), SL.c, [9, 5], 90);

/* 76 · Pie Strip: six 60° wedges (rim vertices 4j…4j+4) tessellate in a strip, tips alternately up and down. */
const PS = stock([6, 13], 3);
const ROW = 1.5 * Math.sqrt(3);
const strip = Array.from({ length: 6 }, (_, j) =>
  place(PS.wedge(4 * j, 4 * j + 4), PS.c, [2.25 + 1.5 * j, j % 2 ? 3.5 + ROW : 3.5], (((j % 2 ? 240 : 60) - 60 * j) % 360 + 360) % 360),
);

/* 77 · Hex Bolt: hexagon head from the stock (two opposite lines, step 60°) and a shank sawn from a second board. */
const HB = stock([6, 14.5], 3);
const BOLT_BOARD: Polygon = rect(8.5, 1, 2, 4);
const HEAD_AT: Point = [4, 3];
const bolt = {
  head: place([HB.v(0), HB.v(4), HB.v(8), HB.v(12), HB.v(16), HB.v(20)], HB.c, HEAD_AT),
  shank: place(rect(8.5, 1, 2, 3), [8.5, 1], [HEAD_AT[0] - 1, HEAD_AT[1] + (HB.v(4)[1] - HB.c[1])]),
};

/* 78 · Sunrise: step 45°. Cut (half + half), lift a half, Turn 2 and Cut (two quarters), lift one, Turn 3 and Cut (two eighths). */
const SN = stock([6, 13], 3);
const SUN: Point = [6, 8];
const sun = place(SN.wedge(12, 24), SN.c, SUN);
const rayMid = place(SN.wedge(0, 6), SN.c, [6, 4.7], 225);
const rayL = place(SN.wedge(6, 9), SN.c, [3, 4.7], 135);
const rayR = place(SN.wedge(9, 12), SN.c, [9, 4.7], 135);

/* 79 · Octagon Plaque: slanted opposite lines through rim vertices 15–18 and 3–6, step 45° (an eighth of the rim). */
const OC = stock([6, 12.5], 3);
const plaque = place([0, 3, 6, 9, 12, 15, 18, 21].map((k) => OC.v(k)), OC.c, [6, 4]);

/* 80 · The Star Frame: radius 2.5, step 60°, three lines (top facet, bottom facet, through the centre). Three Cuts leave six
   equilateral triangles with their points at the centre (rim vertices 4j…4j+4). Set point-out round a hexagonal gap. */
const BR = 2.505;
const ST = stock([6, 14], BR);
const GAP: Point = [6, 5.2];
const star = Array.from({ length: 6 }, (_, j) => {
  const a = ((30 + 60 * j) * Math.PI) / 180;
  const tip = BR * Math.sqrt(3);
  return place([ST.c, ST.v(4 * j), ST.v(4 * j + 4)], ST.c, [GAP[0] + tip * Math.cos(a), GAP[1] + tip * Math.sin(a)], 180);
});

/*
 * Exact targets. The facet lines sit a hair inside their chords (INSET), so the pieces are a hair smaller than the ideal
 * outlines above; these are the placed pieces of each intended solution (Sunrise rounded to 8 places so the four wedges never exceed the blank).
 */
const PENNANT_TARGET: Polygon[] = [
  [[6, 2.507999982], [8.592879989, 6.999], [3.407120011, 6.999]],
];
const BRICK_TARGET: Polygon[] = [
  [[7.996, 2.004000211], [7.996, 7.192152211], [5.004, 7.192152211], [5.004, 2.004000211]],
];
const BOLT_TARGET: Polygon[] = [
  [[3, 5.598076211], [5, 5.598076211], [5, 8.598076211], [3, 8.598076211]],
  [[1.004618805, 2.999999999], [2.502309194, 0.405924], [5.497690805, 0.405924], [6.995381195, 3.000000001], [5.497690806, 5.594076], [2.502309195, 5.594076]],
];
const SUNRISE_TARGET: Polygon[] = [
  [[3, 8], [3.10222252, 7.22354286], [3.40192379, 6.5], [3.87867966, 5.87867966], [4.5, 5.40192379], [5.22354286, 5.10222252], [6, 5], [6.77645714, 5.10222252], [7.5, 5.40192379], [8.12132034, 5.87867966], [8.59807621, 6.5], [8.89777748, 7.22354286], [9, 8]],
  [[6, 4.7], [3.87867966, 2.57867966], [4.5, 2.10192379], [5.22354286, 1.80222252], [6, 1.7], [6.77645714, 1.80222252], [7.5, 2.10192379], [8.12132034, 2.57867966]],
  [[3, 1.7], [3, 4.7], [0.87867966, 2.57867966], [1.5, 2.10192379], [2.22354287, 1.80222252]],
  [[11.12132034, 2.57867966], [9, 4.7], [9, 1.7], [9.77645713, 1.80222252], [10.5, 2.10192379]],
];
const PLAQUE_TARGET: Polygon[] = [
  [[3.004329775, 4], [3.881741159, 1.881741158], [6, 1.004329775], [8.118258841, 1.881741159], [8.995670225, 4], [8.118258841, 6.118258841], [5.999999999, 6.995670224], [3.881741158, 6.118258841]],
];
const STAR_TARGET: Polygon[] = [
  [[9.7575, 7.369393636], [7.25712446, 7.369383478], [8.507309404, 5.203999636], [8.507320813, 5.203999636]],
  [[7.250202243, 7.373393273], [6, 9.538787273], [4.749820813, 7.373393273]],
  [[4.742887269, 7.369403794], [2.2425, 7.369393636], [3.492696419, 5.204009723]],
  [[9.7575, 3.030606364], [8.507303581, 5.195990277], [7.257112731, 3.030596206]],
  [[7.250179187, 3.026606727], [4.749797757, 3.026606727], [6, 0.861212727]],
  [[4.74287554, 3.030616522], [3.492690596, 5.196000364], [3.492679187, 5.196000364], [2.2425, 3.030606364]],
];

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

  {
    id: 'c8-pennant',
    name: 'Three-Sided Blank',
    difficulty: 6.5,
    objective: 'Turn the blank into a triangle, then stand it point up on the outline.',
    hint: 'One saw line, three cuts: Cut, Turn a third of the way round, Cut, Turn, Cut. The facets meet on the rim and leave a triangle. Lift it and turn it point up.',
    plank: { shape: PN.poly, material: 'pine' },
    lathe: { centre: PN.c, step: 120, saw: [line(PN.v(20), PN.v(4), PN)] },
    target: PENNANT_TARGET,
    parCuts: 3,
    solution: [press, turn(), press, turn(), press, pennant.step],
  },
  {
    id: 'c8-petals',
    name: 'Four Petals',
    difficulty: 7,
    objective: 'Quarter the blank and set the four pieces at the corners of the square.',
    hint: 'A saw line through the centre slices wedges that all stay on the lathe. Cut, Turn a quarter, Cut again: that is four quarters (three cuts). Place each with its square corner on a corner of the outline.',
    plank: { shape: PT.poly, material: 'oak' },
    lathe: { centre: PT.c, step: 90, saw: [line(PT.v(0), PT.v(12))] },
    target: petals.map((p) => p.poly),
    parCuts: 3,
    solution: [press, turn(), press, ...petals.map((p) => p.step)],
  },
  {
    id: 'c8-brick',
    name: 'Half-Turn Brick',
    difficulty: 7,
    objective: 'Turn the blank into a block, then stand it on end on the outline.',
    hint: 'This lathe turns in half-turns, and its two saw lines shave the top and the left at once. One Cut, one Turn, one more Cut: four facets and a block. Then stand it up.',
    plank: { shape: BK.poly, material: 'walnut' },
    lathe: { centre: BK.c, step: 180, saw: [line(BK.v(14), BK.v(22), BK), line(BK.v(10), BK.v(14), BK)] },
    target: BRICK_TARGET,
    parCuts: 4,
    solution: [press, turn(), press, brick.step],
  },
  {
    id: 'c8-sails',
    name: 'Twin Sails',
    difficulty: 7.5,
    objective: 'Make a hull and two sails: the half bowl goes under the deck, a quarter on each side above it.',
    hint: 'Cut through the centre for two halves. Lift one half away now: a piece you move leaves the lathe, so the next Cut leaves it whole. Turn a quarter and Cut again to split only the half still on the lathe.',
    plank: { shape: SL.poly, material: 'pine' },
    lathe: { centre: SL.c, step: 90, saw: [line(SL.v(0), SL.v(12))] },
    target: [hull.poly, sailL.poly, sailR.poly],
    parCuts: 2,
    solution: [press, hull.step, turn(), press, sailL.step, sailR.step],
  },
  {
    id: 'c8-pie-strip',
    name: 'Pie Strip',
    difficulty: 8,
    objective: 'Slice the blank into six equal wedges and lay them tip up, tip down along the strip.',
    hint: 'Sixty-degree turns and a line through the centre: Cut, Turn, Cut, Turn, Cut gives six wedges in five cuts. Alternate them point up and point down so their sides meet.',
    plank: { shape: PS.poly, material: 'oak' },
    lathe: { centre: PS.c, step: 60, saw: [line(PS.v(0), PS.v(12))] },
    target: strip.map((p) => p.poly),
    parCuts: 5,
    solution: [press, turn(), press, turn(), press, ...strip.map((p) => p.step)],
  },
  {
    id: 'c8-bolt',
    name: 'Hex Bolt',
    difficulty: 8,
    objective: 'Turn a hexagon head from the blank, saw a shank from the small board, and join them on the outline.',
    hint: 'Two saw lines shave opposite sides at once, so three Cuts with a sixty-degree Turn between them give all six faces. The small board is not on the lathe: saw it freehand to length.',
    plank: { shape: HB.poly, material: 'walnut' },
    extraPlanks: [{ shape: BOLT_BOARD, material: 'oak' }],
    lathe: { centre: HB.c, step: 60, saw: [line(HB.v(16), HB.v(20), HB), line(HB.v(4), HB.v(8), HB)] },
    target: BOLT_TARGET,
    parCuts: 7,
    solution: [press, turn(), press, turn(), press, { type: 'cut', from: [8, 4], to: [11, 4] }, bolt.head.step, bolt.shank.step],
  },
  {
    id: 'c8-sunrise',
    name: 'Sunrise',
    difficulty: 8.5,
    objective: 'Make a half sun and three rays, a wide one between two narrow ones, and set the rays above the sun.',
    hint: 'You need a half, a quarter and two eighths. Cut, then lift the half with its round side up (it is the sun). Turn a quarter and Cut the half that is left, then lift one quarter. Only the last quarter is still on the lathe: Turn three eighths and Cut it in two.',
    plank: { shape: SN.poly, material: 'pine' },
    lathe: { centre: SN.c, step: 45, saw: [line(SN.v(0), SN.v(12))] },
    target: SUNRISE_TARGET,
    parCuts: 3,
    solution: [press, sun.step, turn(2), press, rayMid.step, turn(3), press, rayL.step, rayR.step],
  },
  {
    id: 'c8-plaque',
    name: 'Octagon Plaque',
    difficulty: 9,
    objective: 'Turn the blank into an eight-sided plaque and lift it onto the outline.',
    hint: 'The two saw lines are opposite each other and slanted, so each Cut shaves two faces. Turn an eighth of a circle between Cuts: four Cuts, eight faces.',
    plank: { shape: OC.poly, material: 'walnut' },
    lathe: { centre: OC.c, step: 45, saw: [line(OC.v(15), OC.v(18), OC), line(OC.v(3), OC.v(6), OC)] },
    target: PLAQUE_TARGET,
    parCuts: 8,
    solution: [press, turn(), press, turn(), press, turn(), press, plaque.step],
  },
  {
    id: 'c8-boss',
    name: 'The Star Frame',
    difficulty: 10,
    objective: 'Turn the blank into six triangles and ring them point-out around the hexagonal gap.',
    hint: 'Three saw lines: a facet on top, a facet underneath and one through the centre, so each Cut shaves two faces and slices. Three Cuts with a sixty-degree Turn between them leave six triangles; the shavings are scrap. Set each triangle with its point outward.',
    plank: { shape: ST.poly, material: 'walnut' },
    lathe: { centre: ST.c, step: 60, saw: [line(ST.v(16), ST.v(20), ST), line(ST.v(4), ST.v(8), ST), centreLine(ST.c, 3.2, TILT)] },
    target: STAR_TARGET,
    parCuts: 11,
    solution: [press, turn(), press, turn(), press, ...star.map((p) => p.step)],
  },
];
