import type { Point, Polygon } from '../geometry/types';
import type { ValidationOptions } from '../geometry/validation';
import type { ToolId } from '../engine/tools';

/** The workbench is a fixed portrait board in units. Levels are authored in these coordinates. */
export const BOARD = { width: 12, height: 18 } as const;

/** 'log' = round log cross-section (end grain, bark rim). */
export type Material = 'oak' | 'walnut' | 'pine' | 'log';

/** The optional round-log track: its own chapter and difficulty curve, unlocked mid-campaign. */
export const LOG_TRACK = {
  title: 'Round Logs',
  blurb: 'End grain, wedges and arcs, cut through the heart',
  /** Main-campaign level that unlocks the first log level. */
  unlockAfter: 'house',
} as const;

/** The workshop-rules track: special tools and wood rules, gated by workshop rank. */
export const WORKSHOP_TRACK = {
  title: 'Workshop Rules',
  blurb: 'Jigsaw, chisel and glue; grain, knots, two-sided and extra boards',
  /** Workshop rank that opens the track (tools may need more, see TOOL_INFO). */
  rank: 3,
} as const;

/**
 * Chapters group the campaign by position, ten levels each; the last level of a chapter is its
 * boss plank. The difficulty curve rises through 1–20, eases off for a breather in 21–25, climbs
 * to the level-40 finale, eases again at 41–43 while the tools are introduced, then climbs to 60,
 * so every boss is the peak of its chapter. From chapter 7 on, each chapter brings one new idea: it
 * opens easier (≥ 6) and climbs to its boss (≥ 9). Chapter ids are stable
 * (saved achievements are keyed by them); levels unlock one after another, so a boss also
 * gates the next chapter.
 */
export interface Chapter {
  id: string;
  title: string;
  blurb: string;
  /** Inclusive 1-based campaign positions. */
  from: number;
  to: number;
  /** Id of the boss plank (the chapter's last level). */
  boss: string;
  /** Wood chips paid once, the first time the boss is solved. */
  bonus: number;
}

export const CHAPTERS: readonly Chapter[] = [
  { id: 'apprentice', title: 'Apprentice Bench', blurb: 'Straight cuts, turns and a first house', from: 1, to: 10, boss: 'house', bonus: 25 },
  { id: 'journeyman', title: 'Joiner’s Row', blurb: 'Angles, symmetry and fewer cuts', from: 11, to: 20, boss: 'mitre-frame', bonus: 40 },
  { id: 'craftsman', title: 'Craftsman’s Loft', blurb: 'A tea break, then irregular stock', from: 21, to: 30, boss: 'bookends', bonus: 60 },
  { id: 'master', title: 'Master’s Hall', blurb: 'Every cut counts', from: 31, to: 40, boss: 'grand-finale', bonus: 100 },
  { id: 'toolwall', title: 'The Tool Wall', blurb: 'Jigsaw curves, chisel notches and glue-ups', from: 41, to: 50, boss: 'c5-boss', bonus: 150 },
  { id: 'timberyard', title: 'Timber Yard', blurb: 'Grain, knots, two faces and spare boards', from: 51, to: 60, boss: 'c6-boss', bonus: 200 },
  { id: 'orders', title: 'Custom Orders', blurb: 'Real jobs for real customers', from: 61, to: 70, boss: 'c7-boss', bonus: 200 },
  { id: 'lathe', title: 'The Lathe', blurb: 'Round stock, a fixed saw and a turning spindle', from: 71, to: 80, boss: 'c8-boss', bonus: 220 },
  { id: 'mirror', title: 'Mirror Shop', blurb: 'Every cut happens twice', from: 81, to: 90, boss: 'c9-boss', bonus: 240 },
  { id: 'nightshift', title: 'Night Shift', blurb: 'One lamp, and a plan from memory', from: 91, to: 100, boss: 'c10-boss', bonus: 260 },
  { id: 'conveyor', title: 'Conveyor Line', blurb: 'Cut while the board rolls by', from: 101, to: 110, boss: 'c11-boss', bonus: 280 },
  { id: 'warped', title: 'Warped Wood', blurb: 'Boards that spring when you cut them', from: 111, to: 120, boss: 'c12-boss', bonus: 300 },
  { id: 'dovetail', title: 'Dovetail Dojo', blurb: 'Joints that lock together', from: 121, to: 130, boss: 'c13-boss', bonus: 320 },
];

/**
 * Steps of the intended solution. Used by automated tests (and for visual hints), run
 * through exactly the same rules as gameplay.
 *
 * - `cut`: a saw stroke from `from` to `to` in world coordinates.
 * - `move`: picks the piece containing `pick` (a point in the ORIGINAL plank frame),
 *   sets its absolute rotation to `rotate` degrees and positions it so that `anchor`
 *   (also original-plank frame) lands on world point `to`.
 */
export type SolutionStep =
  | { type: 'cut'; from: Point; to: Point }
  /** `flip`: place the piece back face up (mirrored before rotating). Two-sided levels only. */
  | { type: 'move'; pick: Point; rotate?: number; flip?: boolean; anchor: Point; to: Point }
  /** Jigsaw path in world coordinates (≤ 24 points), same rules as a drawn path. */
  | { type: 'jigsaw'; path: Point[] }
  /** Chisel tap at a world point on a piece edge. */
  | { type: 'chisel'; at: Point }
  /** Glue the piece under world point `a` to the piece under world point `b`. */
  | { type: 'glue'; a: Point; b: Point }
  /** Lathe levels: turn everything still on the lathe by `times` × the lathe's step (default once). */
  | { type: 'turn'; times?: number }
  /** Lathe levels: saw along the lathe's fixed line(s). */
  | { type: 'lathe-cut' }
  /** Conveyor levels: let the belt run for `seconds` (author multiples of BELT_STEP so Step can reach them). */
  | { type: 'wait'; seconds: number };

/**
 * The Lathe. The main plank is round stock mounted on a spindle at `centre`.
 *
 * - Stock on the lathe can't be sawn freehand (the stroke is refused), only by the Cut control,
 *   which saws along each fixed line in `saw` in turn (world coordinates, authored to span the stock).
 *   Each piece a line splits counts one cut, as everywhere else.
 * - After a Cut, pieces that still touch the spindle centre stay on the lathe; the others fall off:
 *   they are pushed straight out from the centre until clear of the stock's swing (and kept on the
 *   bench). A line through the centre therefore slices wedges that all stay mounted; an offset line
 *   shaves facets off and drops the offcuts.
 * - Turn rotates everything on the lathe by `step` degrees clockwise about the centre (no cut).
 * - Moving, rotating or flipping a piece takes it off the lathe for good; normal rules apply to it.
 */
export interface LatheDef {
  centre: Point;
  /** Degrees per Turn (clockwise on screen). Multiples of 15 keep vertices on log rims. */
  step: number;
  saw: [Point, Point][];
}

/**
 * Mirror Shop. A mirror line on the bench (`{ x }` vertical, `{ y }` horizontal): every saw stroke and
 * jigsaw path is applied a second time, reflected across it, right after the original. Each piece
 * either stroke splits counts one cut (the reflection is not free), so a stroke whose reflection lands
 * on wood costs extra; move pieces clear of it or make the reflection useful. A stroke that is its own
 * reflection (perpendicular to, or along, the mirror) is applied once. The action is refused only when
 * neither stroke cuts anything. Chisel taps are not mirrored.
 */
export type MirrorDef = { x: number } | { y: number };

/**
 * Night Shift (rendering only). The target shows for `preview` seconds at the start, after Restart and
 * after each hint step; then it is dark except inside a lamp of radius `lamp` around the pointer, the last
 * touch or the selected piece. Pieces stay visible. Assisted cutting keeps the board fully lit.
 */
export interface NightDef {
  /** Seconds the full target shows (default 3). */
  preview?: number;
  /** Lamp radius in board units (default 1.75). */
  lamp?: number;
}

/**
 * Conveyor Line. Each lane is a horizontal band `y: [top, bottom]`; pieces whose centroid starts in a lane
 * ride it at `speed` units per second (negative = leftwards). Belt pieces wrap around: a group of pieces
 * cut from one board re-enters on the far side once its anchor (the board's starting centroid x) passes
 * BELT_MARGIN units beyond the edge. Cuts apply where a piece is at that moment; offcuts stay on the belt.
 * Picking a piece up (move or glue tool) takes it off the belt for good.
 *
 * Gang saw: one saw stroke that splits several belt pieces counts as ONE cut in total (pieces off the
 * belt still count one each), so lining boards up across lanes, by waiting, saves cuts.
 * The belt is engine state advanced by `GameEngine.tick`; the game runs it only while playing.
 */
export interface ConveyorDef {
  lanes: { y: [number, number]; speed: number }[];
}

/**
 * Warped Wood. Boards spring when a saw stroke or jigsaw path releases them: of each piece the cut splits,
 * the largest part stays put and every other part turns `angle` degrees (clockwise; negative =
 * anticlockwise) about its own centroid, then slides straight out along the cut's normal until clear of
 * the part that stayed. When parts tie on area (within 1e-9 units²) the one whose centroid sits higher on
 * the board (lower world y) stays, then the one further left (lower x), whatever direction the stroke was
 * drawn in. Pieces can't be turned by hand on these levels (moves keep their rotation), so
 * springing is the only way to turn wood: plan which part is smaller and pre-angle cuts to compensate.
 * Solution `move` steps must give the piece's current rotation. Don't combine with `flippable`.
 */
export interface WarpDef {
  angle: number;
}

export interface Plank {
  shape: Polygon;
  material: Material;
}

export interface LevelDef {
  id: string;
  name: string;
  /** Authored difficulty, 1 (trivial) to 10 (hardest). Halves allowed. */
  difficulty: number;
  /** One-line goal shown at level start. */
  objective: string;
  /** Contextual hint text. */
  hint: string;
  plank: Plank;
  /** Further boards on the bench (same frame as `plank`). One piece each. */
  extraPlanks?: Plank[];
  /** Target silhouette (one or more polygons). */
  target: Polygon[];
  /** Number of cuts in the intended (optimal) solution. */
  parCuts: number;
  solution: SolutionStep[];
  /** Optional contextual coaching for the first levels. */
  coach?: 'cut' | 'move' | 'rotate' | 'jigsaw' | 'chisel' | 'glue';
  validation?: ValidationOptions;
  /** Extra tools allowed on this level (saw and move are always available). */
  tools?: ToolId[];
  /** Required grain direction in the finished piece (plank grain runs along x). */
  grain?: 'horizontal' | 'vertical';
  /** Defects (plank frame). No knot may show inside the target. */
  knots?: Polygon[];
  /** Two-sided boards: pieces may be flipped over. */
  flippable?: boolean;
  /** Custom Orders chapter: the customer's note shown before the level and their thanks after it. */
  story?: { client: string; request: string; thanks: string };
  /** Chapter 8 · The Lathe (see LatheDef). The main plank starts on the lathe. */
  lathe?: LatheDef;
  /** Chapter 9 · Mirror Shop (see MirrorDef). */
  mirror?: MirrorDef;
  /** Chapter 10 · Night Shift (see NightDef). */
  night?: NightDef;
  /** Chapter 11 · Conveyor Line (see ConveyorDef). */
  conveyor?: ConveyorDef;
  /** Chapter 12 · Warped Wood (see WarpDef). */
  warp?: WarpDef;
  /**
   * Chapter 13 · Dovetail Dojo. `'dovetail'`: the chisel cuts a dovetail socket instead of a square notch:
   * a 0.5 mouth on the edge (snapped to the 0.5 grid along the edge, kept a grid step clear of its ends),
   * 0.5 deep, flaring to 0.75 wide at the bottom. The removed wood is a matching tail (narrow end on the
   * edge), so a socket's offcut locks into another board's socket. Validation tolerance stays below half
   * a socket's area.
   */
  notch?: 'square' | 'dovetail';
}

/**
 * The small, always-loaded face of a level: all that progress, unlocks, chapter maths, the Home
 * "continue" line and the meta rules need. Generated (levelIndex.gen.ts) from the full data, which
 * loads lazily (loadLevels.ts).
 */
export interface LevelInfo {
  id: string;
  name: string;
  /** Authored difficulty, 1–10. */
  difficulty: number;
  /** Plank material (the wood library marks species as met from it). */
  material: Material;
  /** Workshop rank the level needs: 1, or its track's rank / the rank of the tools it uses. */
  rank: number;
}
