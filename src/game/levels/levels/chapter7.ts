import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 7 · Custom Orders: customer jobs (story) using everything learned so far: saw, move, jigsaw,
 * chisel, glue, grain, knots, flip, extra boards. Campaign slots 61–70; the last level is the boss `c7-boss`.
 *
 * Four customers come back through the chapter:
 *   Mabel Okafor (Kettle & Crumb café) 61, 64, 69 · Ines Adeyemi (Year 3 teacher) 62, 66
 *   Bram Tidewell (retired sailor) 63, 65 · Hollis Pike (beekeeper) 67, 68 · all four meet in the boss.
 *
 * Targets are built from the pieces the intended solution produces: `place` puts a piece shape (plank
 * frame) exactly the way the game's `move` does (same transform code), and returns both the placed
 * polygon (for the target) and the matching solution step, so the two can't drift apart.
 * Planks sit in the lower half of the bench, targets in the upper half.
 */

function place(
  shape: Polygon,
  pick: Point,
  anchor: Point,
  to: Point,
  opts: { rot?: number; flip?: boolean } = {},
): { poly: Polygon; step: SolutionStep } {
  const { rot = 0, flip = false } = opts;
  const poly = transformPolygon(placeByAnchor(rot, anchor, to, flip), shape);
  const step: SolutionStep = { type: 'move', pick, anchor, to, ...(rot ? { rotate: rot } : {}), ...(flip ? { flip: true } : {}) };
  return { poly, step };
}

/** Knot outline: a 12-sided oval. */
function knot(cx: number, cy: number, rx: number, ry: number): Polygon {
  return Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/* 61 · Arrow Sign: two corner cuts turn the plank into a pointed sign. */
const ARROW: Polygon = [[2, 13], [8, 13], [10, 14.5], [8, 16], [2, 16]];
const arrow = place(ARROW, [4, 14.5], [2, 13], [2, 4]);

/* 62 · Birdhouse: roof triangle, a 4-wide body and a thin post out of one board. */
const BH_ROOF: Polygon = [[6, 11], [10, 13], [2, 13]];
const BH_BODY: Polygon = rect(4, 13, 4, 3);
const BH_POST: Polygon = rect(8, 13, 0.5, 3);
const bhRoof = place(BH_ROOF, [6, 12.5], [2, 13], [2, 4.5]);
const bhBody = place(BH_BODY, [6, 14.5], [4, 13], [4, 4.5]);
const bhPost = place(BH_POST, [8.25, 14.5], [8, 13], [5.75, 7.5]);

/* 63 · Lighthouse: three boards. The tower is a trapezoid, the gallery has its corners chiselled, the roof is a triangle. */
const LH_TOWER: Polygon = [[0.5, 17], [6.5, 17], [6.5, 16], [5, 13], [2, 13], [0.5, 16]];
const LH_GALLERY: Polygon = [[7.5, 14], [10.5, 14], [10.5, 14.5], [11, 14.5], [11, 15], [7, 15], [7, 14.5], [7.5, 14.5]];
const LH_ROOF: Polygon = [[8.5, 16], [10, 17.5], [7, 17.5]];
const lhTower = place(LH_TOWER, [3.5, 15], [2, 13], [4.5, 4.5]);
const lhGallery = place(LH_GALLERY, [9, 14.75], [7, 14], [4, 3.5]);
const lhRoof = place(LH_ROOF, [8.5, 17], [7, 17.5], [4.5, 3.5]);

/* 64 · Mug Sign: body and saucer from one board, the C handle jigsawed out of a second one. */
const BITE_R = 1;
const biteAngles = [-80, -60, -40, -20, 0, 20, 40, 60, 80];
const bite: Polygon = biteAngles.map((a): Point => [r6(8 + BITE_R * Math.cos((a * Math.PI) / 180)), r6(14 + BITE_R * Math.sin((a * Math.PI) / 180))]);
const biteTop = bite[0][1];
const biteBottom = bite[bite.length - 1][1];
const biteLeftOut: Point = [7.6, biteTop];
const MUG_OUTER: Polygon = [[8, 12.5], [10, 12.5], [11, 13.5], [11, 14.5], [10, 15.5], [8, 15.5]];
const MUG_HANDLE: Polygon = [[8, 12.5], [10, 12.5], [11, 13.5], [11, 14.5], [10, 15.5], [8, 15.5], [8, biteBottom], ...bite.slice().reverse(), [8, biteTop]];
const mugBody = place(rect(0.5, 12, 5, 3), [3, 13.5], [0.5, 12], [3, 4]);
const mugSaucer = place(rect(0.5, 15, 7, 1), [4, 15.5], [0.5, 15], [2, 7]);
const mugHandle = place(MUG_HANDLE, [10, 14], [8, 12.5], [8, 4]);

/* 65 · Sailboat: hull trapezoid, two mirror-image sails from one board's diagonal (one is flipped), and a mast. */
const SB_HULL: Polygon = [[2, 15], [10, 15], [10, 15.5], [9, 17], [3, 17], [2, 15.5]];
const SB_SAIL_A: Polygon = [[2, 10], [5, 14.5], [2, 14.5]];
const SB_SAIL_B: Polygon = [[2, 10], [5, 10], [5, 14.5]];
const sbHull = place(SB_HULL, [6, 16], [2, 15], [2, 8]);
const sbSailR = place(SB_SAIL_A, [2.5, 14], [2, 14.5], [6.25, 8]);
const sbSailL = place(SB_SAIL_B, [4.5, 12], [5, 10], [5.75, 8], { rot: 180, flip: true });
const sbMast = place(rect(10.5, 10, 0.5, 5.5), [10.75, 12], [10.5, 10], [5.75, 2.5]);

/* 66 · Bookcase: two uprights, three shelves; the knotted strips are left over. */
const bcUprightL = place(rect(1, 12, 7, 1), [4, 12.5], [1, 12], [4, 2], { rot: 90 });
const bcUprightR = place(rect(1, 13, 7, 1), [4, 13.5], [1, 13], [8, 2], { rot: 90 });
const bcShelves = [2, 5, 8].map((y, i) => place(rect(8.5, 15 + i, 3, 1), [10, 15.5 + i], [8.5, 15 + i], [4, y]));

/* 67 · Beehive: a glued block, one jigsaw arc for the dome, then grooves and a doorway chiselled. */
const DOME_ARC: Polygon = [180, 160, 140, 120, 100, 80, 60, 40, 20, 0].map((a): Point => [r6(6 + 2.6 * Math.cos((a * Math.PI) / 180)), r6(14 - 2.7 * Math.sin((a * Math.PI) / 180))]);
const HIVE: Polygon = [
  [3, 16], [5.5, 16], [5.5, 15.5], [6.5, 15.5], [6.5, 16], [9, 16], [9, 15.5], [8.5, 15.5], [8.5, 15], [9, 15], [9, 14], ...DOME_ARC.slice().reverse(), [3, 14], [3, 15], [3.5, 15], [3.5, 15.5], [3, 15.5],
];
const hive = place(HIVE, [6, 13.5], [3, 16], [3, 9]);

/* 68 · Weathervane: arrow with a forked tail (jigsaw), a cross-bar and a post. */
const VANE: Polygon = [[1.5, 12], [8.5, 12], [10.5, 13], [8.5, 14], [1.5, 14], [1.5, 13.5], [1.9, 13.5], [3, 13], [1.9, 12.5], [1.5, 12.5]];
const vaneArrow = place(VANE, [6, 13], [1.5, 12], [1.5, 3]);
const vanePost = place(rect(11, 11, 1, 6), [11.5, 14], [11, 11], [5.5, 5]);
const vaneArmL = place(rect(1.5, 15, 2, 0.5), [2.5, 15.25], [1.5, 15], [3.5, 7]);
const vaneArmR = place(rect(3.5, 15, 2, 0.5), [4.5, 15.25], [3.5, 15], [6.5, 7]);

/* 69 · Menu board: grain runs upright, so every piece is stood on end. A crown of notches along the top. */
const menuPanelPoly: Polygon = [
  [1.5, 12], [6, 12], [6, 16], [1, 16], [1, 15.5], [1.5, 15.5], [1.5, 15], [1, 15], [1, 14], [1.5, 14], [1.5, 13.5], [1, 13.5], [1, 12.5], [1.5, 12.5],
];
const menuPanel = place(menuPanelPoly, [4, 14], [1, 16], [4, 2.5], { rot: 90 });
const menuLegL = place(rect(1, 16, 4, 1), [3, 16.5], [1, 17], [4.5, 7.5], { rot: 90 });
const menuLegR = place(rect(5, 16, 4, 1), [7, 16.5], [5, 17], [6.5, 7.5], { rot: 90 });

/* 70 · The Fair Stall (boss). */
const ARCH: Point[] = [[3.5, 12.2], [3.65, 11.7], [4, 11.4], [4.5, 11.3], [5, 11.4], [5.35, 11.7], [5.5, 12.2]];
const STALL_WALL: Polygon = [[2, 10], [7, 10], [7, 13], [5.5, 13], ...ARCH.slice().reverse(), [3.5, 13], [2, 13]];
const counterPoly: Polygon = [[1.5, 14], [1.5, 14.5], [1, 14.5], [1, 15], [8, 15], [8, 14.5], [7.5, 14.5], [7.5, 14]];
const ROOF_A: Polygon = [[1, 15.5], [5, 15.5], [5, 18]];
const ROOF_B: Polygon = [[1, 15.5], [5, 18], [1, 18]];
const stallWall = place(STALL_WALL, [3, 10.7], [2, 10], [3.5, 5]);
const stallCounter = place(counterPoly, [4.5, 14.5], [1, 14], [2.5, 8]);
const stallRoofR = place(ROOF_B, [2, 17.5], [1, 18], [6, 5]);
const stallRoofL = place(ROOF_A, [4, 16.5], [5, 15.5], [6, 5], { rot: 180, flip: true });

export const chapter7Levels: LevelDef[] = [
  {
    id: 'c7-arrow-sign',
    name: 'Arrow Sign',
    difficulty: 6,
    objective: 'Cut the sign that points the way to the café door.',
    hint: 'Saw a corner off each end of the right side, both cuts meeting at the point, then lift the pointed sign up to the target.',
    plank: { shape: rect(2, 13, 8, 3), material: 'oak' },
    target: [arrow.poly],
    parCuts: 2,
    story: {
      client: 'Mabel Okafor, Kettle & Crumb',
      request: 'I run the café on Mill Street and people walk straight past my door. I need an arrow sign pointing at it. Nothing fancy, just very pointy.',
      thanks: 'Three people followed the arrow before lunch. One was the postman, but it still counts.',
    },
    solution: [
      { type: 'cut', from: [7.2, 12.4], to: [10.8, 15.1] },
      { type: 'cut', from: [7.2, 16.6], to: [10.8, 13.9] },
      arrow.step,
    ],
  },
  {
    id: 'c7-birdhouse',
    name: 'Birdhouse',
    difficulty: 6.5,
    objective: 'Build the birdhouse: wide roof, narrow body, and a post to stand on.',
    hint: 'Saw the roof strip off and cut its two slopes. Trim the body to four wide, then saw a thin post from the offcut.',
    plank: { shape: rect(2, 11, 8, 5), material: 'pine' },
    target: [bhRoof.poly, bhBody.poly, bhPost.poly],
    parCuts: 6,
    story: {
      client: 'Ines Adeyemi, Year 3 teacher',
      request: 'Twenty-four children want to build a birdhouse and none of them is allowed near the saw. Could you make the grown-up version, with a roof big enough to keep the rain off a very small family?',
      thanks: 'The sparrows moved in on Tuesday. The class has named all of them Gerald.',
    },
    solution: [
      { type: 'cut', from: [1.6, 13], to: [10.4, 13] },
      { type: 'cut', from: [1.6, 13.2], to: [6.4, 10.8] },
      { type: 'cut', from: [10.4, 13.2], to: [5.6, 10.8] },
      { type: 'cut', from: [4, 16.5], to: [4, 12.9] },
      { type: 'cut', from: [8, 16.5], to: [8, 12.9] },
      { type: 'cut', from: [8.5, 16.5], to: [8.5, 12.9] },
      bhRoof.step,
      bhBody.step,
      bhPost.step,
    ],
  },
  {
    id: 'c7-lighthouse',
    name: 'Lighthouse',
    difficulty: 7,
    objective: 'Build the lighthouse from three boards: tower, gallery and roof. Chisel the gallery corners.',
    hint: 'Saw the tower board into a trapezoid, tap both top corners of the gallery board with the chisel, and cut the roof board into a triangle. Stack all three.',
    plank: { shape: rect(0.5, 13, 6, 4), material: 'oak' },
    extraPlanks: [
      { shape: rect(7, 14, 4, 1), material: 'oak' },
      { shape: rect(7, 16, 3, 1.5), material: 'oak' },
    ],
    target: [lhTower.poly, lhGallery.poly, lhRoof.poly],
    parCuts: 6,
    tools: ['chisel'],
    story: {
      client: 'Bram Tidewell, retired sailor',
      request: 'Forty years at sea and now my garden looks out over a field. I am not having a view with nothing guarding it. Build me a lighthouse, and make it look after the sheep.',
      thanks: 'The field is properly guarded now. The sheep seem to approve, though they never say much.',
    },
    solution: [
      { type: 'cut', from: [0.35, 16.3], to: [2.15, 12.7] },
      { type: 'cut', from: [6.65, 16.3], to: [4.85, 12.7] },
      { type: 'chisel', at: [7.25, 14] },
      { type: 'chisel', at: [10.75, 14] },
      { type: 'cut', from: [6.6, 17.9], to: [8.9, 15.6] },
      { type: 'cut', from: [10.4, 17.9], to: [8.1, 15.6] },
      lhTower.step,
      lhGallery.step,
      lhRoof.step,
    ],
  },
  {
    id: 'c7-mug-sign',
    name: 'Mug Sign',
    difficulty: 7.5,
    objective: 'Make a mug on a saucer. The handle is a C, cut with the jigsaw.',
    hint: 'Saw the long board into a mug body and a saucer strip. On the small board, jigsaw a half-round bite out of the left edge: what is left is the handle.',
    plank: { shape: rect(0.5, 12, 7, 4), material: 'walnut' },
    extraPlanks: [{ shape: MUG_OUTER, material: 'walnut' }],
    target: [mugBody.poly, mugSaucer.poly, mugHandle.poly],
    parCuts: 3,
    tools: ['jigsaw'],
    story: {
      client: 'Mabel Okafor, Kettle & Crumb',
      request: 'Mabel again. The arrow worked a little too well, so now I need something for the window: a mug on a saucer, with a proper handle. I am told the handle is the tricky part.',
      thanks: 'It is in the window. A man asked if we sell the mug. We do not. We sell what goes in it.',
    },
    solution: [
      { type: 'cut', from: [0.1, 15], to: [7.9, 15] },
      { type: 'cut', from: [5.5, 11.6], to: [5.5, 15.1] },
      { type: 'jigsaw', path: [biteLeftOut, ...bite, [7.6, biteBottom]] },
      mugBody.step,
      mugSaucer.step,
      mugHandle.step,
    ],
  },
  {
    id: 'c7-sailboat',
    name: 'Sailboat',
    difficulty: 8,
    objective: 'Build the sailboat. The board is finished on both sides, so one sail must be flipped.',
    hint: 'Saw the hull into a trapezoid and the sail board corner to corner. The two triangles face the same way, so flip one to make the pair of sails either side of the mast.',
    plank: { shape: rect(2, 15, 8, 2), material: 'pine' },
    extraPlanks: [
      { shape: rect(2, 10, 3, 4.5), material: 'pine' },
      { shape: rect(10.5, 10, 0.5, 5.5), material: 'pine' },
    ],
    target: [sbHull.poly, sbSailR.poly, sbSailL.poly, sbMast.poly],
    flippable: true,
    parCuts: 3,
    story: {
      client: 'Bram Tidewell, retired sailor',
      request: 'The lighthouse needs company. A sailboat, two sails, a mast between them. Yes, the sails are mirror images of each other. That is your problem, not mine.',
      thanks: 'She floats. Well, she sits on the shelf. But she would float.',
    },
    solution: [
      { type: 'cut', from: [1.8, 15.2], to: [3.2, 17.3] },
      { type: 'cut', from: [10.2, 15.2], to: [8.8, 17.3] },
      { type: 'cut', from: [1.85, 9.775], to: [5.15, 14.725] },
      sbHull.step,
      sbSailR.step,
      sbSailL.step,
      sbMast.step,
    ],
  },
  {
    id: 'c7-bookcase',
    name: 'Bookcase',
    difficulty: 8.5,
    objective: 'Build the bookcase from clean wood. No knot may show.',
    hint: 'Saw the wide board into strips and use the two without a knot as uprights. Saw the other board into strips too, and skip the one with the knot in it.',
    plank: { shape: rect(1, 11, 7, 3), material: 'pine' },
    extraPlanks: [{ shape: rect(8.5, 14, 3, 4), material: 'pine' }],
    knots: [knot(4, 11.5, 0.45, 0.3), knot(10, 14.5, 0.45, 0.3)],
    target: [bcUprightL.poly, bcUprightR.poly, ...bcShelves.map((s) => s.poly)],
    parCuts: 5,
    story: {
      client: 'Ines Adeyemi, Year 3 teacher',
      request: 'Ines again. The birdhouse was such a hit that the class now wants a library corner. A small bookcase, please, and mind the knots: nobody wants a knot where a book should sit.',
      thanks: 'Forty-one books on it already. Forty of them are about birds.',
    },
    solution: [
      { type: 'cut', from: [0.6, 12], to: [8.4, 12] },
      { type: 'cut', from: [0.6, 13], to: [8.4, 13] },
      { type: 'cut', from: [8.1, 15], to: [11.9, 15] },
      { type: 'cut', from: [8.1, 16], to: [11.9, 16] },
      { type: 'cut', from: [8.1, 17], to: [11.9, 17] },
      bcUprightL.step,
      bcUprightR.step,
      ...bcShelves.map((s) => s.step),
    ],
  },
  {
    id: 'c7-beehive',
    name: 'Beehive',
    difficulty: 9,
    objective: 'Glue the boards, jigsaw the dome, then chisel the grooves and the doorway.',
    hint: 'Glue first so the jigsaw cuts both boards at once. Draw one arch from the left edge to the right edge, then tap a groove on each side and two taps side by side for the door.',
    plank: { shape: rect(3, 11, 6, 2.5), material: 'oak' },
    extraPlanks: [{ shape: rect(3, 13.5, 6, 2.5), material: 'oak' }],
    target: [hive.poly],
    parCuts: 5,
    tools: ['glue', 'jigsaw', 'chisel'],
    story: {
      client: 'Hollis Pike, beekeeper',
      request: 'My bees have filed several complaints about their box. I would like a proper hive: round shoulders, a groove or two for style, and a little door at the bottom. Glue the boards first, bees hate a draught.',
      thanks: 'The first bee inspected it for ten minutes, then moved in. I count that as a five-star review.',
    },
    solution: [
      { type: 'glue', a: [6, 12], b: [6, 14.75] },
      { type: 'jigsaw', path: [[2.6, 14], ...DOME_ARC, [9.4, 14]] },
      { type: 'chisel', at: [3, 15.25] },
      { type: 'chisel', at: [9, 15.25] },
      { type: 'chisel', at: [5.75, 16] },
      { type: 'chisel', at: [6.25, 16] },
      hive.step,
    ],
  },
  {
    id: 'c7-weathervane',
    name: 'Weathervane',
    difficulty: 9,
    objective: 'Make the weathervane: a forked-tail arrow on a tall post, with two cross arms.',
    hint: 'Saw the arrow board to a point on the right. Use the jigsaw for the V in the tail on the left. Halve the thin bar for two arms, and set the arrow on top of the post.',
    plank: { shape: rect(1.5, 12, 9, 2), material: 'walnut' },
    extraPlanks: [
      { shape: rect(11, 11, 1, 6), material: 'walnut' },
      { shape: rect(1.5, 15, 4, 0.5), material: 'walnut' },
    ],
    target: [vaneArrow.poly, vanePost.poly, vaneArmL.poly, vaneArmR.poly],
    parCuts: 4,
    tools: ['jigsaw'],
    story: {
      client: 'Hollis Pike, beekeeper',
      request: 'Hollis again. I would like to know which way the wind is coming from, so I can tell the bees to put on a jumper. A long arrow, a forked tail, a pair of cross arms and a tall post, please.',
      thanks: 'It points north-ish. The bees have decided that is close enough.',
    },
    solution: [
      { type: 'cut', from: [8.1, 11.8], to: [10.9, 13.2] },
      { type: 'cut', from: [8.1, 14.2], to: [10.9, 12.8] },
      { type: 'jigsaw', path: [[1.1, 12.5], [1.9, 12.5], [3, 13], [1.9, 13.5], [1.1, 13.5]] },
      vaneArrow.step,
      vanePost.step,
      { type: 'cut', from: [3.5, 14.6], to: [3.5, 15.9] },
      vaneArmL.step,
      vaneArmR.step,
    ],
  },
  {
    id: 'c7-menu-board',
    name: 'Menu Board',
    difficulty: 9.5,
    objective: 'Build the menu board on legs, grain upright, with a crown of notches on top.',
    hint: 'Saw the panel and two legs out of the plank and chisel three notches in the panel’s left edge. Then stand everything on end: that edge becomes the top.',
    plank: { shape: rect(1, 12, 9, 5), material: 'oak' },
    target: [menuPanel.poly, menuLegL.poly, menuLegR.poly],
    grain: 'vertical',
    parCuts: 7,
    tools: ['chisel'],
    story: {
      client: 'Mabel Okafor, Kettle & Crumb',
      request: 'Third time, I know. I want a chalkboard menu on legs for the pavement. The grain should stand upright like in a proper café, and give the top a crown, because the soup of the day deserves one.',
      thanks: 'The soup of the day is chalked up. Spelled wrong, but chalked up.',
    },
    solution: [
      { type: 'cut', from: [0.6, 16], to: [10.4, 16] },
      { type: 'cut', from: [6, 11.6], to: [6, 16.1] },
      { type: 'cut', from: [5, 17.4], to: [5, 15.9] },
      { type: 'cut', from: [9, 17.4], to: [9, 15.9] },
      { type: 'chisel', at: [1, 12.25] },
      { type: 'chisel', at: [1, 13.75] },
      { type: 'chisel', at: [1, 15.25] },
      menuPanel.step,
      menuLegL.step,
      menuLegR.step,
    ],
  },
  {
    id: 'c7-boss',
    name: 'The Fair Stall',
    difficulty: 10,
    objective: 'Build the fair stall. Grain runs side to side, no knot may show, and boards can be flipped.',
    hint: 'Glue the two oak boards, saw off the knotty ends and jigsaw the arched hatch. Chisel both counter corners, then cut the walnut board corner to corner: one roof half needs flipping.',
    plank: { shape: rect(1, 10, 7, 1.5), material: 'oak' },
    extraPlanks: [
      { shape: rect(1, 11.5, 7, 1.5), material: 'oak' },
      { shape: rect(1, 14, 7, 1), material: 'pine' },
      { shape: rect(1, 15.5, 4, 2.5), material: 'walnut' },
    ],
    knots: [knot(1.5, 10.7, 0.4, 0.3), knot(7.5, 12.3, 0.4, 0.3)],
    target: [stallRoofL.poly, stallRoofR.poly, stallWall.poly, stallCounter.poly],
    grain: 'horizontal',
    flippable: true,
    parCuts: 6,
    tools: ['glue', 'jigsaw', 'chisel'],
    story: {
      client: 'Mabel Okafor and friends',
      request: 'The Harvest Fair is on Saturday and every stall is taken except mine. Ines is doing the bunting, Bram the flags and Hollis the honey. I need a proper stall: roof, serving hatch, counter. You do the wood.',
      thanks: 'Sold out by noon. Honey, flags, a class choir and a very good coffee, all under one roof. You built that roof.',
    },
    solution: [
      { type: 'glue', a: [4, 10.7], b: [4, 12.2] },
      { type: 'cut', from: [2, 9.6], to: [2, 13.4] },
      { type: 'cut', from: [7, 9.6], to: [7, 13.4] },
      { type: 'jigsaw', path: [[3.5, 13.4], ...ARCH, [5.5, 13.4]] },
      { type: 'chisel', at: [1.25, 14] },
      { type: 'chisel', at: [7.75, 14] },
      { type: 'cut', from: [0.6, 15.25], to: [5.4, 18.25] },
      stallWall.step,
      stallCounter.step,
      stallRoofR.step,
      stallRoofL.step,
    ],
  },
];
