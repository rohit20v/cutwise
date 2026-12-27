import { rect } from '../../geometry/polygon';
import type { Point, Polygon } from '../../geometry/types';
import { placeByAnchor, transformPolygon } from '../../geometry/transforms';
import type { LevelDef, SolutionStep } from '../levelTypes';

/*
 * Chapter 12 · Warped Wood: boards spring when a cut releases them. On a cut the largest part stays and
 * every other part turns `warp.angle` degrees about its centroid and slides clear. Hands can't turn warped
 * wood, so a level is planned backwards: which part will be the smaller one, and how far will it turn?
 * Campaign slots 111–120; the last level is the boss `c12-boss`.
 *
 * Targets are built from the pieces the intended solution produces: `place` puts a piece shape (the
 * piece's own frame, i.e. the frame of the board it was cut from) exactly the way `move` does. `rot` is
 * the rotation the piece has at that moment (the sum of its springs), which moves must repeat.
 */

function place(shape: Polygon, pick: Point, rot: number, anchor: Point, to: Point): { poly: Polygon; step: SolutionStep } {
  const poly = transformPolygon(placeByAnchor(rot, anchor, to), shape);
  const step: SolutionStep = { type: 'move', pick, anchor, to, ...(rot ? { rotate: rot } : {}) };
  return { poly, step };
}

const H = Math.SQRT1_2;

/* 111 · Spring Back (the two end blocks lie flat as the base) */
const springTarget: Polygon[] = [[[4, 2], [8, 2], [8, 5], [9, 5], [9, 7], [3, 7], [3, 5], [4, 5]]];

/* 112 · Fence Post: one cut; the 3-wide end is the smaller part and stands up as a post. */
const fpPost = place(rect(2, 13, 3, 2), [3.5, 14], 90, [2, 13], [5, 3]);
const fpBase = place(rect(5, 13, 5, 2), [7.5, 14], 0, [5, 13], [3, 6]);

/* 113 · Banner: the triangle at the slanted end springs 45° and hangs point-down under the flat board. */
const BANNER_PLANK: Polygon = [[2, 15], [5, 12], [10, 12], [10, 15]];
const banBody = place(rect(5, 12, 5, 3), [7.5, 13.5], 0, [5, 12], [3, 3]);
const banTip = place([[2, 15], [5, 12], [5, 15]], [4.2, 14.2], 45, [5, 15], [5.5, 6 + 3 * H - 3e-8]);

/* 114 · Reverse Slope: the wedge springs half a turn, so its slope faces the other way. */
const REV_PLANK: Polygon = [[1, 16], [4, 12], [11, 12], [11, 16]];
const revBody = place(rect(4, 12, 7, 4), [7, 14], 0, [4, 12], [1, 5]);
const revWedge = place([[1, 16], [4, 12], [4, 16]], [3.5, 15], 180, [4, 16], [8, 5]);

/* 115 · Staircase: two cuts; each of the two end pieces is the smaller part in turn. */
const stBase = place(rect(7, 13, 4, 2), [9, 14], 0, [7, 13], [4, 8]);
const stLow = place(rect(1, 13, 2.5, 2), [2, 14], 90, [1, 13], [6, 5.5]);
const stHigh = place(rect(3.5, 13, 3.5, 2), [5, 14], 90, [3.5, 13], [8, 4.5]);

/* 116 · Gatehouse: the left end springs into a post; the post is moved clear, cut again, and its small top
   springs a second time (turned 180° in all). */
const ghBase = place(rect(5, 14, 5, 2), [7.5, 15], 0, [5, 14], [3, 7]);
const ghSquare = place(rect(3, 14, 2, 2), [4, 15], 90, [3, 14], [5, 5]);
const ghChimney = place(rect(2, 14, 1, 2), [2.5, 15], 180, [2, 14], [8, 7]);

/* 117 · Corner Turn: both corner wedges spring a quarter turn anticlockwise and meet as a square. */
const ctBody: Polygon = [[4, 13], [9, 13], [9, 14], [7, 16], [2, 16], [2, 15]];
const ctWedgeA: Polygon = [[2, 13], [4, 13], [2, 15]];
const ctWedgeB: Polygon = [[9, 14], [9, 16], [7, 16]];
const ctBodyP = place(ctBody, [5, 15], 0, [4, 13], [2, 7]);
const ctA = place(ctWedgeA, [2.5, 13.5], 270, [2, 13], [4, 6]);
const ctB = place(ctWedgeB, [8.5, 15.5], 270, [9, 14], [4, 4]);

/* 118 · Counterweight: a second board is glued on so the right-hand side outweighs the tower. */
const cwBase = place(rect(7.5, 13, 4, 2), [9.5, 14], 0, [7.5, 13], [4, 8]);
const cwTower = place(rect(1, 13, 4, 2), [3, 14], 90, [1, 13], [6, 4]);
const cwPost = place(rect(5, 13, 2.5, 2), [6, 14], 90, [5, 13], [8, 5.5]);

/* 119 · Battlements: one jigsaw path takes two merlons out of the top edge; both spring a quarter turn. */
const BT_WALL: Polygon = [[2, 13], [3, 13], [3, 14.5], [5, 14.5], [5, 13], [7, 13], [7, 15], [8, 15], [8, 13], [10, 13], [10, 16], [2, 16]];
const BT_PATH: Point[] = [[3, 12.5], [3, 14.5], [5, 14.5], [5, 13], [7, 13], [7, 15], [8, 15], [8, 12.5]];
const btWall = place(BT_WALL, [6, 15], 0, [2, 13], [2, 8]);
const btTall = place(rect(3, 13, 2, 1.5), [4, 13.7], 90, [3, 13], [6.5, 6]);
const btFlat = place(rect(7, 13, 1, 2), [7.5, 14], 90, [7, 13], [10, 7]);

/* 120 · The Crooked Keep (boss): glue a counterweight on, spring a lean-to tower and a post, then cut the
   tower again so its sloping top springs a second time (180° in all) and becomes a corbel. */
const KEEP_A: Polygon = [[1, 14], [3, 12], [7, 12], [7, 14]];
const kpBase = place(rect(7.5, 12, 4, 2), [9.5, 13], 0, [7.5, 12], [4, 8]);
const kpPost = place(rect(5, 12, 2.5, 2), [6, 13], 90, [5, 12], [8, 5.5]);
const kpSquare = place(rect(3, 12, 2, 2), [4, 13], 90, [3, 12], [6, 6]);
const kpCorbel = place([[1, 14], [3, 12], [3, 14]], [2.5, 13.5], 180, [3, 14], [8, 5.5]);

export const chapter12Levels: LevelDef[] = [
  /* 111 · Spring Back: two 2-wide end cuts; each end is the smaller part, springs a quarter turn and
     lies flat as a 3 × 2 block for the base. */
  {
    id: 'c12-spring-back',
    name: 'Spring Back',
    difficulty: 6,
    objective: 'Build the step: a block on top of a wide base.',
    hint: 'Warped boards can’t be turned by hand. When a cut frees a piece, the smaller part springs a quarter turn, so stand-up ends become lying-down blocks.',
    plank: { shape: [[2, 12], [10, 12], [10, 15], [2, 15]], material: 'oak' },
    warp: { angle: 90 },
    target: springTarget,
    parCuts: 2,
    solution: [
      { type: 'cut', from: [8, 11.5], to: [8, 15.5] },
      { type: 'cut', from: [4, 11.5], to: [4, 15.5] },
      { type: 'move', pick: [6, 13.5], anchor: [4, 12], to: [4, 2] },
      { type: 'move', pick: [9, 13.5], rotate: 90, anchor: [8, 15], to: [3, 5] },
      { type: 'move', pick: [3, 13.5], rotate: 90, anchor: [2, 15], to: [6, 5] },
    ],
  },
  {
    id: 'c12-fence-post',
    name: 'Fence Post',
    difficulty: 6.5,
    objective: 'Stand a post on the left end of a long base.',
    hint: 'Saw once. The smaller part springs a quarter turn, so the 3-wide end stands up as a post, 3 tall. The bigger part stays where it is.',
    plank: { shape: rect(2, 13, 8, 2), material: 'pine' },
    warp: { angle: 90 },
    target: [fpPost.poly, fpBase.poly],
    parCuts: 1,
    solution: [{ type: 'cut', from: [5, 12.5], to: [5, 15.5] }, fpPost.step, fpBase.step],
  },
  {
    id: 'c12-banner',
    name: 'Banner',
    difficulty: 7,
    objective: 'Hang a point-down triangle under the board to make a banner.',
    hint: 'This warp turns an eighth of a turn (45°). Saw the slanted end off: it springs 45° and its long slanted edge comes out flat.',
    plank: { shape: BANNER_PLANK, material: 'walnut' },
    warp: { angle: 45 },
    target: [banBody.poly, banTip.poly],
    parCuts: 1,
    solution: [{ type: 'cut', from: [5, 11.5], to: [5, 15.5] }, banBody.step, banTip.step],
  },
  {
    id: 'c12-reverse-slope',
    name: 'Reverse Slope',
    difficulty: 7,
    objective: 'Make the slope face the other way: sloped on the right, flat on the left.',
    hint: 'This warp turns half a turn (180°). Cut the sloping end off: it springs upside down, and the slope now leans the other way. Put it on the right end.',
    plank: { shape: REV_PLANK, material: 'oak' },
    warp: { angle: 180 },
    target: [revBody.poly, revWedge.poly],
    parCuts: 1,
    solution: [{ type: 'cut', from: [4, 11.5], to: [4, 16.5] }, revBody.step, revWedge.step],
  },
  {
    id: 'c12-staircase',
    name: 'Staircase',
    difficulty: 7.5,
    objective: 'Raise two posts of different heights on a short base.',
    hint: 'Each cut springs the smaller side. Cut 2.5 from the left end, then 3.5 more: both small pieces stand up, and the 4-wide end stays flat as the base.',
    plank: { shape: rect(1, 13, 10, 2), material: 'pine' },
    warp: { angle: 90 },
    target: [stBase.poly, stLow.poly, stHigh.poly],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [3.5, 12.5], to: [3.5, 15.5] },
      { type: 'cut', from: [7, 12.5], to: [7, 15.5] },
      stBase.step,
      stLow.step,
      stHigh.step,
    ],
  },
  {
    id: 'c12-gatehouse',
    name: 'Gatehouse',
    difficulty: 8,
    objective: 'Build a base with a square tower and a narrow chimney.',
    hint: 'A piece that springs can be cut again, and then its smaller part springs once more. Cut the left end, stand it up clear of the board, then cut it across and the sprung bit turns again.',
    plank: { shape: rect(2, 14, 8, 2), material: 'oak' },
    warp: { angle: 90 },
    target: [ghBase.poly, ghSquare.poly, ghChimney.poly],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [5, 13.5], to: [5, 16.5] },
      { type: 'move', pick: [3.5, 15], rotate: 90, anchor: [2, 14], to: [4, 5] },
      { type: 'cut', from: [1, 6], to: [5, 6] },
      ghBase.step,
      ghSquare.step,
      ghChimney.step,
    ],
  },
  {
    id: 'c12-corner-turn',
    name: 'Corner Turn',
    difficulty: 8,
    objective: 'Set the board down and make the two corner wedges into a square on top.',
    hint: 'This warp turns the other way (anticlockwise, 90°). Saw both corners off along the slants: each wedge springs, and the two meet along their long edges to make a square.',
    plank: { shape: rect(2, 13, 7, 3), material: 'walnut' },
    warp: { angle: -90 },
    target: [ctBodyP.poly, ctA.poly, ctB.poly],
    parCuts: 2,
    solution: [
      { type: 'cut', from: [4.5, 12.5], to: [1.5, 15.5] },
      { type: 'cut', from: [9.5, 13.5], to: [6.5, 16.5] },
      ctBodyP.step,
      ctA.step,
      ctB.step,
    ],
  },
  {
    id: 'c12-counterweight',
    name: 'Counterweight',
    difficulty: 8.5,
    objective: 'Raise a 4-tall tower and a shorter post on a base, using both boards.',
    hint: 'The larger part always stays put. Glue the small board to the big one first: then the right-hand side outweighs the 4-wide left end, so the left end springs up as the tower.',
    plank: { shape: rect(1, 13, 6, 2), material: 'oak' },
    extraPlanks: [{ shape: rect(6, 16, 4.5, 2), material: 'oak' }],
    warp: { angle: 90 },
    tools: ['glue'],
    target: [cwBase.poly, cwTower.poly, cwPost.poly],
    parCuts: 2,
    solution: [
      { type: 'move', pick: [8, 17], anchor: [6, 16], to: [7, 13] },
      { type: 'glue', a: [4, 14], b: [9, 14] },
      { type: 'cut', from: [5, 12.5], to: [5, 15.5] },
      { type: 'cut', from: [7.5, 12.5], to: [7.5, 15.5] },
      cwBase.step,
      cwTower.step,
      cwPost.step,
    ],
  },
  {
    id: 'c12-battlements',
    name: 'Battlements',
    difficulty: 9,
    objective: 'Cut two merlons out of the wall in one pass and stand them on the wall.',
    hint: 'Pick the jigsaw and draw one path that dips into the top edge twice: a wide dip and a narrow deep one. Each loose piece springs a quarter turn, so the wide one stands and the narrow one lies down.',
    plank: { shape: rect(2, 13, 8, 3), material: 'pine' },
    warp: { angle: 90 },
    tools: ['jigsaw'],
    target: [btWall.poly, btTall.poly, btFlat.poly],
    parCuts: 1,
    solution: [{ type: 'jigsaw', path: BT_PATH }, btWall.step, btTall.step, btFlat.step],
  },
  {
    id: 'c12-boss',
    name: 'The Crooked Keep',
    difficulty: 9.5,
    objective: 'Raise the keep: a base, a square tower, a post and a corbel.',
    hint: 'Glue the small board on first so the left end is the lighter side and springs into the lean-to tower. A second cut springs the post. Stand the tower clear, cut off its sloping top: it springs again, half a turn in all, and becomes the corbel.',
    plank: { shape: KEEP_A, material: 'walnut' },
    extraPlanks: [{ shape: rect(6, 15, 4.5, 2), material: 'walnut' }],
    warp: { angle: 90 },
    tools: ['glue'],
    target: [kpBase.poly, kpSquare.poly, kpPost.poly, kpCorbel.poly],
    parCuts: 3,
    solution: [
      { type: 'move', pick: [8, 16], anchor: [6, 15], to: [7, 12] },
      { type: 'glue', a: [5, 13], b: [9, 13] },
      { type: 'cut', from: [5, 11.5], to: [5, 14.5] },
      { type: 'cut', from: [7.5, 11.5], to: [7.5, 14.5] },
      { type: 'move', pick: [4, 13], rotate: 90, anchor: [5, 12], to: [4, 8] },
      { type: 'cut', from: [1, 6], to: [5, 6] },
      kpBase.step,
      kpPost.step,
      kpSquare.step,
      kpCorbel.step,
    ],
  },
];
