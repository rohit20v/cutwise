/**
 * Pure game rules shared by the interactive engine and the automated tests.
 *
 * A piece is stored as its shape in the ORIGINAL PLANK FRAME (the world frame at level
 * start) plus a rigid transform to its current world placement. Consequences:
 *  - shapes never accumulate float drift from repeated moves/rotations;
 *  - wood grain (defined in plank frame) stays continuous across cuts;
 *  - every piece is provably a rigid motion of a part of the original plank.
 */
import { area, centroid } from '../geometry/area';
import { intersect, multiToPC, regionsArea, toPC } from '../geometry/boolean';
import { linePolygonChords } from '../geometry/intersections';
import { chiselNotch, mergePolygons, sharedBoundaryLength, type MergeFailure, type NotchFailure } from '../geometry/joinery';
import { dist, normalizeOrientation, pointInPolygon, pointOnBoundary, pointStrictlyInside, roundPoint } from '../geometry/polygon';
import { splitPolygonByPolyline, type PolylineSplitFailure } from '../geometry/polyline';
import { splitPolygonByLine } from '../geometry/splitting';
import {
  applyTransform,
  cosSinDeg,
  IDENTITY,
  invertPoint,
  normalizeDeg,
  relativePoint,
  rotateAbout,
  transformPolygon,
  type Transform,
} from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import { DEFAULT_VALIDATION, validateAssembly, type AssemblyReport, type ValidationIssue, type ValidationOptions } from '../geometry/validation';
import { BOARD, type ConveyorDef, type LatheDef, type LevelDef, type Material, type MirrorDef } from '../levels/levelTypes';

export interface Piece {
  id: string;
  /** Shape in original plank frame. */
  shape: Polygon;
  transform: Transform;
  material: Material;
  /** Whole knot outlines (same frame as `shape`) that overlap this piece. Drawn clipped to it. */
  knots?: Polygon[];
  /** Lathe levels: still on the spindle (turned by Turn, sawn only by the lathe's Cut). */
  mounted?: true;
  /**
   * Conveyor levels: riding lane `lane`. `x` is the wrap anchor of the board it was cut from (world x,
   * valid for the stored transform), so pieces cut from one board wrap together.
   */
  belt?: { lane: number; x: number };
}

export const CUT_RULES = {
  /** Shortest stroke accepted as a cut (units). */
  minStroke: 0.5,
  /** Default leniency: the stroke may stop this far short of the edge (units). */
  strokeExtension: 0.3,
  /** Chords shorter than this are ignored (units). */
  minChord: 0.15,
  /** Resulting pieces must be at least this large (units²). */
  minPieceArea: 0.04,
  /** Saw kerf. Zero keeps puzzles exact; the geometry engine supports > 0. */
  kerf: 0,
  /** Jigsaw paths are simplified to at most this many points. */
  maxPathPoints: 24,
  /** Chisel notch side and its snapping step along the edge (units). */
  notchSize: 0.5,
  /** Glue needs the pieces' edges to touch along at least this length (units). */
  minGlueContact: 0.25,
  /** Dovetail notches widen by this much on each side at their bottom (units). */
  dovetailFlare: 0.125,
  /** Gap left between a sprung (warped) piece and the part that stayed, and between a dropped lathe offcut and the stock's swing (units). */
  releaseGap: 0.25,
} as const;

/** Conveyor: belt pieces wrap once their anchor is this far past a board edge (units). */
export const BELT_MARGIN = 2;
/** Conveyor: the belt stops on, and Step advances by, multiples of this many seconds. */
export const BELT_STEP = 0.5;

/** Knots (whole outlines) that overlap `shape`; undefined when none. */
function knotsOn(knots: readonly Polygon[] | undefined, shape: Polygon): Polygon[] | undefined {
  const on = knots?.filter((k) => regionsArea(intersect(toPC(k), toPC(shape))) > 1e-9);
  return on?.length ? on : undefined;
}

/** A new piece cut from `parent`: same placement, material, (overlapping) knots, lathe and belt state. */
function offspring(parent: Piece, id: string, shape: Polygon): Piece {
  const child: Piece = { id, shape, transform: { ...parent.transform }, material: parent.material };
  const knots = knotsOn(parent.knots, shape);
  if (knots) child.knots = knots;
  if (parent.mounted) child.mounted = true;
  if (parent.belt) child.belt = parent.belt;
  return child;
}

/**
 * One piece per plank: `p0` for the main plank, then `p1`, `p2`… for extra planks. On lathe levels the
 * main plank starts mounted; on conveyor levels every plank whose centroid lies in a lane rides it.
 */
export function createInitialPieces(level: LevelDef): Piece[] {
  return [level.plank, ...(level.extraPlanks ?? [])].map((plank, i) => {
    const shape = normalizeOrientation(plank.shape.map((p) => roundPoint(p)));
    const piece: Piece = { id: `p${i}`, shape, transform: { ...IDENTITY }, material: plank.material };
    const knots = knotsOn(level.knots, shape);
    if (knots) piece.knots = knots;
    if (level.lathe && i === 0) piece.mounted = true;
    if (level.conveyor) {
      const [cx, cy] = centroid(shape);
      const lane = level.conveyor.lanes.findIndex(({ y }) => cy >= y[0] && cy <= y[1]);
      if (lane >= 0) piece.belt = { lane, x: cx };
    }
    return piece;
  });
}

/** The piece placed at `transform` by hand: picking it up takes it off the lathe and the belt. */
export function placed(piece: Piece, transform: Transform): Piece {
  const out: Piece = { ...piece, transform };
  delete out.mounted;
  delete out.belt;
  return out;
}

/** Keeps a piece's centroid on the board (with a small margin). */
export function clampToBoard(piece: Piece, t: Transform): Transform {
  const c = worldCentroid(piece, t);
  const m = 0.4;
  const cx = Math.min(BOARD.width - m, Math.max(m, c[0]));
  const cy = Math.min(BOARD.height - m, Math.max(m, c[1]));
  if (cx === c[0] && cy === c[1]) return t;
  return { ...t, tx: t.tx + (cx - c[0]), ty: t.ty + (cy - c[1]) };
}

export function worldPolygon(piece: Piece, transform: Transform = piece.transform): Polygon {
  return transformPolygon(transform, piece.shape);
}

export function worldCentroid(piece: Piece, transform: Transform = piece.transform): Point {
  return applyTransform(transform, centroid(piece.shape));
}

/** Topmost piece containing the world point (pieces later in the array are on top). */
export function hitTestPieces(pieces: readonly Piece[], p: Point, slop = 0): Piece | undefined {
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    const local = invertPoint(piece.transform, p);
    if (pointInPolygon(local, piece.shape) || pointOnBoundary(local, piece.shape, Math.max(slop, 1e-7))) {
      return piece;
    }
  }
  return undefined;
}

/** Largest distance from the shape centroid to a vertex — used for UI handle placement. */
export function pieceRadius(piece: Piece): number {
  const c = centroid(piece.shape);
  return piece.shape.reduce((m, p) => Math.max(m, dist(c, p)), 0);
}

// ---------------------------------------------------------------------------------------
// Cutting
// ---------------------------------------------------------------------------------------

/** Why a saw, jigsaw, chisel or glue action was refused. */
export type CutRejection =
  | 'too-short'
  | 'missed'
  | 'not-across'
  | PolylineSplitFailure
  | NotchFailure
  | MergeFailure
  | 'same-piece'
  /** Freehand cut on stock that is on the lathe. */
  | 'on-lathe'
  /** Lathe Cut with nothing on the lathe. */
  | 'lathe-empty'
  /** Assisted cutting: the hint is a lathe cut but the stock isn't turned to line it up with the saw. */
  | 'lathe-align';

export interface CutOptions {
  /** How far (units) the stroke may stop short of an edge and still count as crossing. */
  extension?: number;
  kerf?: number;
  /** Pieces the stroke leaves alone. */
  skip?: (piece: Piece) => boolean;
  /** Rejection reported when nothing was cut but the stroke touched a skipped piece. */
  skipped?: CutRejection;
  /** Warped wood: released parts turn by this many degrees (see WarpDef). */
  spring?: number;
  /**
   * The stroke in a piece's own (plank) frame, computed exactly by the caller instead of inverting the
   * piece's world transform and rounding (lathe: the fixed saw line turned back about the centre).
   */
  localLine?: (piece: Piece) => [Point, Point];
}

export type CutOutcome =
  | {
      ok: true;
      pieces: Piece[];
      /** Number of pieces actually split (each counts as one cut). */
      cuts: number;
      splitPieceIds: string[];
      newPieceIds: string[];
      /** World-space chords along which material was cut (for effects). */
      chords: [Point, Point][];
      /** The same chords in ORIGINAL PLANK coordinates (for comparing against solutions). */
      sourceChords: [Point, Point][];
      /** Warped wood: pieces that sprung, with their placement before springing (for the animation). */
      sprung: { id: string; from: Transform }[];
    }
  | { ok: false; reason: CutRejection };

interface CrossInfo {
  crossed: boolean;
  touched: boolean;
  /** Source-frame stroke endpoints. */
  sa: Point;
  sb: Point;
}

function strokeInfo(piece: Piece, a: Point, b: Point, extension: number, local?: [Point, Point]): CrossInfo {
  // Round in source frame so snapped cuts land exactly on authored coordinates.
  const sa = local ? local[0] : roundPoint(invertPoint(piece.transform, a), 1e-6);
  const sb = local ? local[1] : roundPoint(invertPoint(piece.transform, b), 1e-6);
  const len = dist(sa, sb);
  if (len < 1e-9) return { crossed: false, touched: false, sa, sb };
  const chords = linePolygonChords(piece.shape, sa, sb).filter((c) => c.length >= CUT_RULES.minChord);
  const e = extension / len;
  let crossed = false;
  let touched = false;
  for (const c of chords) {
    const overlaps = c.t1 > -e && c.t0 < 1 + e;
    if (overlaps) touched = true;
    if (c.t0 >= -e && c.t1 <= 1 + e) crossed = true;
  }
  return { crossed, touched, sa, sb };
}

/**
 * Warped wood: of the parts cut from one piece, the largest stays and the others turn `angle` degrees
 * about their own centroid, then slide along ±normal (away from the part that stayed) until clear of it.
 * `normal` is the cut's unit normal in world space. Equal areas (within 1e-9) are settled independently
 * of the stroke direction: the part whose world centroid is higher on the board (lower y) stays, then
 * the one further left (lower x).
 */
function springApart(children: Piece[], normal: Point, angle: number, sprung: { id: string; from: Transform }[]) {
  const EPS = 1e-9;
  const stays = (i: number, j: number): boolean => {
    const ai = area(children[i].shape);
    const aj = area(children[j].shape);
    if (Math.abs(ai - aj) > EPS) return ai > aj;
    const [xi, yi] = worldCentroid(children[i]);
    const [xj, yj] = worldCentroid(children[j]);
    if (Math.abs(yi - yj) > EPS) return yi < yj;
    return xi < xj - EPS;
  };
  let keep = 0;
  for (let i = 1; i < children.length; i++) if (stays(i, keep)) keep = i;
  const held = worldPolygon(children[keep]);
  const heldC = worldCentroid(children[keep]);
  children.forEach((child, i) => {
    if (i === keep) return;
    const from = child.transform;
    const turned = rotateAbout(from, angle, worldCentroid(child));
    const c = worldCentroid(child, turned);
    const side = (c[0] - heldC[0]) * normal[0] + (c[1] - heldC[1]) * normal[1] >= 0 ? 1 : -1;
    const dx = normal[0] * side;
    const dy = normal[1] * side;
    let heldMax = -Infinity;
    for (const [x, y] of held) heldMax = Math.max(heldMax, x * dx + y * dy);
    let childMin = Infinity;
    for (const [x, y] of worldPolygon(child, turned)) childMin = Math.min(childMin, x * dx + y * dy);
    const push = Math.max(0, heldMax - childMin) + CUT_RULES.releaseGap;
    children[i] = { ...child, transform: clampToBoard(child, { ...turned, tx: turned.tx + dx * push, ty: turned.ty + dy * push }) };
    sprung.push({ id: child.id, from });
  });
}

/** Creation order of a piece id (`p12` → 12); ids of another form sort after, by name. */
function pieceOrder(id: string): number {
  const m = /^p(\d+)$/.exec(id);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/** Unit normal of the world segment ab. */
function unitNormal(a: Point, b: Point): Point {
  const len = dist(a, b) || 1;
  return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
}

/**
 * Applies a saw stroke from a to b (world). Every piece the stroke fully crosses is split
 * along the straight line; each split counts as one cut. Pieces only partially crossed are
 * left intact. The cut goes straight through the whole piece (like a real saw), so a single
 * line can produce three or more pieces from a concave board.
 *
 * Conveyor gang saw: all the belt pieces one stroke splits count as a single cut together.
 */
export function cutPieces(
  pieces: readonly Piece[],
  a: Point,
  b: Point,
  nextId: () => string,
  options: CutOptions = {},
): CutOutcome {
  if (dist(a, b) < CUT_RULES.minStroke) return { ok: false, reason: 'too-short' };
  const extension = options.extension ?? CUT_RULES.strokeExtension;
  const kerf = options.kerf ?? CUT_RULES.kerf;

  const out: Piece[] = [];
  const splitPieceIds: string[] = [];
  const newPieceIds: string[] = [];
  const sourceChords: [Point, Point][] = [];
  const chords: [Point, Point][] = [];
  const sprung: { id: string; from: Transform }[] = [];
  let firstFailure: CutRejection | null = null;
  let anyTouched = false;
  let skippedTouched = false;
  let beltSplits = 0;
  const splits: { piece: Piece; shapes: Polygon[]; slot: number }[] = [];

  for (const piece of pieces) {
    if (options.skip?.(piece)) {
      if (strokeInfo(piece, a, b, extension).touched) skippedTouched = true;
      out.push(piece);
      continue;
    }
    const info = strokeInfo(piece, a, b, extension, options.localLine?.(piece));
    if (info.touched) anyTouched = true;
    if (!info.crossed) {
      out.push(piece);
      continue;
    }
    const res = splitPolygonByLine(piece.shape, info.sa, info.sb, { minArea: CUT_RULES.minPieceArea, kerf });
    if (!res.ok) {
      firstFailure ??= res.reason;
      out.push(piece);
      continue;
    }
    splitPieceIds.push(piece.id);
    if (piece.belt) beltSplits++;
    for (const c of res.chords) {
      chords.push([applyTransform(piece.transform, c.p0), applyTransform(piece.transform, c.p1)]);
      sourceChords.push([c.p0, c.p1]);
    }
    splits.push({ piece, shapes: res.pieces, slot: out.length });
    out.push(piece);
  }

  // New ids go to the split pieces in creation order (`p<n>`), not stack order: selecting a piece raises it
  // (an unrecorded, display-only change), and a replay of the log must hand out the same ids.
  splits.sort((x, y) => pieceOrder(x.piece.id) - pieceOrder(y.piece.id) || (x.piece.id < y.piece.id ? -1 : x.piece.id > y.piece.id ? 1 : 0));
  const placedChildren = new Map<number, Piece[]>();
  for (const { piece, shapes, slot } of splits) {
    const children = shapes.map((shape) => {
      const id = nextId();
      newPieceIds.push(id);
      return offspring(piece, id, shape);
    });
    if (options.spring) springApart(children, unitNormal(a, b), options.spring, sprung);
    placedChildren.set(slot, children);
  }
  const result = out.flatMap((p, i) => placedChildren.get(i) ?? [p]);

  if (splitPieceIds.length === 0) {
    const skipped = skippedTouched ? options.skipped : undefined;
    return { ok: false, reason: firstFailure ?? skipped ?? (anyTouched ? 'not-across' : 'missed') };
  }
  const cuts = splitPieceIds.length - beltSplits + (beltSplits ? 1 : 0);
  return { ok: true, pieces: result, cuts, splitPieceIds, newPieceIds, chords, sourceChords, sprung };
}

export const CUT_REJECTION_MESSAGES: Record<CutRejection, string> = {
  'too-short': 'Drag further to make a cut',
  missed: 'That line missed the wood',
  'not-across': 'Saw all the way across the piece',
  'degenerate-line': 'That cut is too short',
  'no-intersection': 'That line doesn’t divide the piece',
  'along-edge': 'That runs along an edge, nothing to cut',
  sliver: 'Too close to the edge, that would leave a sliver',
  'area-mismatch': 'That cut didn’t divide cleanly, try again',
  'invalid-geometry': 'That cut didn’t divide cleanly, try again',
  'self-intersecting': 'That path crosses itself',
  'no-edge': 'Tap right on an edge to chisel a notch',
  'edge-too-short': 'That edge is too short for a notch',
  overlapping: 'Those pieces overlap, they can’t be glued',
  hole: 'Gluing those would leave a hole',
  'not-touching': 'Glue needs two pieces with touching edges',
  'same-piece': 'Tap a second piece to glue to',
  'on-lathe': 'That stock is on the lathe: use Turn and Cut',
  'lathe-empty': 'Nothing is on the lathe',
  'lathe-align': 'Turn the stock until the hint lines up with the saw, then press Cut',
};

// ---------------------------------------------------------------------------------------
// Jigsaw (freeform cuts)
// ---------------------------------------------------------------------------------------

/** Plank-frame path of `piece` for a world path (rounded like saw strokes). */
function localPath(piece: Piece, path: readonly Point[]): Point[] {
  return path.map((p) => roundPoint(invertPoint(piece.transform, p), 1e-6));
}

/** Interior chords of segment ab of a polyline, clipped to the segment (parameters 0..1). */
function segmentChords(shape: Polygon, a: Point, b: Point): { t0: number; t1: number }[] {
  return linePolygonChords(shape, a, b).filter((c) => c.t1 > 1e-9 && c.t0 < 1 - 1e-9);
}

function pathTouches(shape: Polygon, pts: readonly Point[]): boolean {
  for (let i = 0; i + 1 < pts.length; i++) if (segmentChords(shape, pts[i], pts[i + 1]).length) return true;
  return false;
}

/**
 * The part of a (plank-frame) path that crosses the piece: from where it first enters to where
 * it last leaves. The path may stop up to `reach` short of the edge at either end. Null when
 * it starts or ends inside the piece (doesn't cross it).
 */
function crossingSpan(shape: Polygon, pts: readonly Point[], reach: number): Point[] | null {
  const n = pts.length;
  const at = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let first = -1;
  let entry: Point | null = null;
  for (let i = 0; i + 1 < n && first < 0; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const c = segmentChords(shape, a, b)[0];
    if (!c) continue;
    first = i;
    const lo = i === 0 ? -reach / dist(a, b) : 0;
    if (c.t0 >= lo - 1e-9) entry = at(a, b, Math.max(lo, c.t0));
  }
  let last = -1;
  let exit: Point | null = null;
  for (let i = n - 2; i >= 0 && last < 0; i--) {
    const a = pts[i];
    const b = pts[i + 1];
    const cs = segmentChords(shape, a, b);
    const c = cs[cs.length - 1];
    if (!c) continue;
    last = i;
    const hi = i === n - 2 ? 1 + reach / dist(a, b) : 1;
    if (c.t1 <= hi + 1e-9) exit = at(a, b, Math.min(hi, c.t1));
  }
  if (!entry || !exit) return null;
  return [entry, ...pts.slice(first + 1, last + 1), exit].map((p) => roundPoint(p, 1e-6));
}

/** Topmost piece a (world) path touches, with its plank-frame path. */
function topTouched(pieces: readonly Piece[], path: readonly Point[]): { piece: Piece; local: Point[] } | null {
  for (let i = pieces.length - 1; i >= 0; i--) {
    const local = localPath(pieces[i], path);
    if (pathTouches(pieces[i].shape, local)) return { piece: pieces[i], local };
  }
  return null;
}

/**
 * Jigsaw: splits the topmost piece the path crosses along the path (straight beyond its ends).
 * Counts as one cut. The path must enter and leave the piece (within `extension`).
 */
export function jigsawPieces(
  pieces: readonly Piece[],
  path: readonly Point[],
  nextId: () => string,
  options: { extension?: number; spring?: number } = {},
): CutOutcome {
  if (path.length < 2) return { ok: false, reason: 'too-short' };
  let length = 0;
  for (let i = 1; i < path.length; i++) length += dist(path[i - 1], path[i]);
  if (length < CUT_RULES.minStroke) return { ok: false, reason: 'too-short' };
  const hit = topTouched(pieces, path);
  if (!hit) return { ok: false, reason: 'missed' };
  const { piece } = hit;
  const span = crossingSpan(piece.shape, hit.local, options.extension ?? CUT_RULES.strokeExtension);
  if (!span) return { ok: false, reason: 'not-across' };
  const res = splitPolygonByPolyline(piece.shape, span, { minArea: CUT_RULES.minPieceArea });
  if (!res.ok) return { ok: false, reason: res.reason };
  const newPieceIds: string[] = [];
  const children = res.pieces.map((shape) => {
    const id = nextId();
    newPieceIds.push(id);
    return offspring(piece, id, shape);
  });
  const sourceChords: [Point, Point][] = [];
  for (let i = 0; i + 1 < span.length; i++) sourceChords.push([span[i], span[i + 1]]);
  const chords = sourceChords.map(([a, b]): [Point, Point] => [applyTransform(piece.transform, a), applyTransform(piece.transform, b)]);
  const sprung: { id: string; from: Transform }[] = [];
  if (options.spring) springApart(children, unitNormal(chords[0][0], chords[chords.length - 1][1]), options.spring, sprung);
  return {
    ok: true,
    pieces: pieces.flatMap((p) => (p === piece ? children : [p])),
    cuts: 1,
    splitPieceIds: [piece.id],
    newPieceIds,
    chords,
    sourceChords,
    sprung,
  };
}

/** Locks a jigsaw path's entry and exit onto nearby vertices / grid marks of the topmost piece it crosses. */
export function snapJigsawPath(pieces: readonly Piece[], path: readonly Point[], radius: number): Point[] {
  const hit = path.length >= 2 ? topTouched(pieces, path) : null;
  const span = hit && crossingSpan(hit.piece.shape, hit.local, radius);
  if (!hit || !span) return [...path];
  const cands = cutSnapCandidates(hit.piece.shape);
  const lock = (q: Point): Point => {
    let best = q;
    let bestScore = Infinity;
    for (const c of cands) {
      const d = dist(c.p, q);
      const score = c.vertex ? d * 0.8 : d;
      if (d <= (c.vertex ? radius : radius * 0.75) && score < bestScore) {
        bestScore = score;
        best = c.p;
      }
    }
    return best;
  };
  span[0] = lock(span[0]);
  span[span.length - 1] = lock(span[span.length - 1]);
  return span.map((p) => applyTransform(hit.piece.transform, p));
}

// ---------------------------------------------------------------------------------------
// Chisel and glue
// ---------------------------------------------------------------------------------------

/**
 * Chisel: removes an edge-aligned notch (CUT_RULES.notchSize square, or a dovetail flaring by `flare`)
 * at the edge of the topmost piece near world point `at` (within `radius`). The chiselled wood becomes
 * an offcut piece. Counts as one cut.
 */
export function chiselPieces(pieces: readonly Piece[], at: Point, radius: number, nextId: () => string, flare = 0): CutOutcome {
  let failure: CutRejection = 'missed';
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    const local = roundPoint(invertPoint(piece.transform, at), 1e-6);
    const res = chiselNotch(piece.shape, local, {
      size: CUT_RULES.notchSize,
      grid: CUT_RULES.notchSize,
      radius,
      minArea: CUT_RULES.minPieceArea,
      flare,
    });
    if (!res.ok) {
      // Keep looking below only when the tap wasn't near this piece at all.
      if (res.reason === 'no-edge' && !pointStrictlyInside(local, piece.shape)) continue;
      failure = res.reason;
      break;
    }
    const newPieceIds: string[] = [];
    const children = [...res.remainder, ...res.offcuts].map((shape) => {
      const id = nextId();
      newPieceIds.push(id);
      return offspring(piece, id, shape);
    });
    const [e0, e1, e2, e3] = res.notch;
    const sourceChords: [Point, Point][] = [
      [e1, e2],
      [e2, e3],
      [e3, e0],
    ];
    return {
      ok: true,
      pieces: pieces.flatMap((p) => (p === piece ? children : [p])),
      cuts: 1,
      splitPieceIds: [piece.id],
      newPieceIds,
      chords: sourceChords.map(([a, b]) => [applyTransform(piece.transform, a), applyTransform(piece.transform, b)]),
      sourceChords,
      sprung: [],
    };
  }
  return { ok: false, reason: failure };
}

export type GlueOutcome = { ok: true; pieces: Piece[]; mergedId: string } | { ok: false; reason: CutRejection };

/**
 * Glue: joins piece `bId` onto piece `aId` (edges touching along ≥ CUT_RULES.minGlueContact, no
 * overlap, no hole). The result lives in A's frame and keeps A's placement, material and texture;
 * B's shape and knots are mapped into A's frame. Takes A's place in the stack. Costs no cuts.
 */
export function gluePieces(pieces: readonly Piece[], aId: string, bId: string, nextId: () => string): GlueOutcome {
  if (aId === bId) return { ok: false, reason: 'same-piece' };
  const a = pieces.find((p) => p.id === aId);
  const b = pieces.find((p) => p.id === bId);
  if (!a || !b) return { ok: false, reason: 'missed' };
  if (sharedBoundaryLength(worldPolygon(a), worldPolygon(b)) < CUT_RULES.minGlueContact) return { ok: false, reason: 'not-touching' };
  const toA = (poly: Polygon) => normalizeOrientation(poly.map((p) => roundPoint(relativePoint(a.transform, b.transform, p))));
  const res = mergePolygons(a.shape, toA(b.shape));
  if (!res.ok) return { ok: false, reason: res.reason };
  const merged: Piece = { id: nextId(), shape: res.shape, transform: { ...a.transform }, material: a.material };
  const knots = [...(a.knots ?? []), ...(b.knots ?? []).map(toA)];
  if (knots.length) merged.knots = knots;
  return { ok: true, pieces: pieces.filter((p) => p !== b).map((p) => (p === a ? merged : p)), mergedId: merged.id };
}

// ---------------------------------------------------------------------------------------
// Workshop validation (geometry + grain + knots)
// ---------------------------------------------------------------------------------------

/** Rotation keeps the plank's (x-axis) grain running the required way. */
export function grainAligned(rot: number, grain: 'horizontal' | 'vertical'): boolean {
  const r = normalizeDeg(rot) % 180;
  const off = grain === 'horizontal' ? Math.min(r, 180 - r) : Math.abs(r - 90);
  return off < 1e-6;
}

/** Area of the piece's knots (clipped to the piece) that lies inside the target, world units². */
function knotAreaShowing(piece: Piece, targetPC: ReturnType<typeof multiToPC>): number {
  let total = 0;
  const shape = toPC(worldPolygon(piece));
  for (const k of piece.knots ?? []) {
    const onPiece = intersect(toPC(transformPolygon(piece.transform, k)), shape);
    if (onPiece.length) total += regionsArea(intersect(multiToPC(onPiece.map((r) => r.outer)), targetPC));
  }
  return total;
}

/** Area of one chisel notch on this level (square, or the larger dovetail trapezoid). */
export function notchArea(level: LevelDef): number {
  const size = CUT_RULES.notchSize;
  return size * (size + (level.notch === 'dovetail' ? CUT_RULES.dovetailFlare : 0));
}

/**
 * Chisel levels: a skipped notch must not pass as "close enough", so the coverage tolerance stays
 * below half a notch's area (the default 1.5% of a large target can exceed a whole 0.5 × 0.5 notch).
 */
function validationFor(level: LevelDef): ValidationOptions | undefined {
  if (!level.tools?.includes('chisel')) return level.validation;
  const targetArea = level.target.reduce((sum, poly) => sum + Math.abs(area(poly)), 0);
  const cap = notchArea(level) / 2 / targetArea;
  const tol = level.validation?.coverageTolerance ?? DEFAULT_VALIDATION.coverageTolerance;
  return { ...level.validation, coverageTolerance: Math.min(tol, cap) };
}

/** Full level validation: the assembly must match the target, with the grain and knot rules. */
export function validateLevel(level: LevelDef, pieces: readonly Piece[]): AssemblyReport {
  const report = validateAssembly(pieces.map((p) => worldPolygon(p)), level.target, validationFor(level));
  if (report.issues.includes('error')) return report;
  const used = report.usedPieces.map((i) => pieces[i]);
  const issues: ValidationIssue[] = [];
  const grain = level.grain;
  if (grain && used.some((p) => !grainAligned(p.transform.rot, grain))) issues.push('grain');
  if (used.some((p) => p.knots)) {
    const targetPC = multiToPC(level.target);
    if (used.some((p) => knotAreaShowing(p, targetPC) > 1e-4)) issues.push('knot');
  }
  return issues.length ? { ...report, solved: false, issues: [...report.issues, ...issues] } : report;
}

// ---------------------------------------------------------------------------------------
// Cut snapping
// ---------------------------------------------------------------------------------------

/** Points on a piece outline (plank frame) a cut can lock onto: vertices and 0.5-unit grid marks. */
function cutSnapCandidates(shape: Polygon, step = 0.5): { p: Point; vertex: boolean }[] {
  const out: { p: Point; vertex: boolean }[] = shape.map((p) => ({ p, vertex: true }));
  const n = shape.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = shape[i];
    const [x2, y2] = shape[(i + 1) % n];
    const add = (t: number) => {
      if (t <= 1e-6 || t >= 1 - 1e-6) return;
      out.push({ p: roundPoint([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], 1e-6), vertex: false });
    };
    if (Math.abs(x2 - x1) > 1e-9) {
      for (let k = Math.ceil(Math.min(x1, x2) / step); k * step <= Math.max(x1, x2); k++) add((k * step - x1) / (x2 - x1));
    } else {
      for (let k = Math.ceil(Math.min(y1, y2) / step); k * step <= Math.max(y1, y2); k++) add((k * step - y1) / (y2 - y1));
    }
    if (Math.abs(y2 - y1) > 1e-9 && Math.abs(x2 - x1) > 1e-9) {
      for (let k = Math.ceil(Math.min(y1, y2) / step); k * step <= Math.max(y1, y2); k++) add((k * step - y1) / (y2 - y1));
    }
  }
  return out;
}

export interface CutSnap {
  a: Point;
  b: Point;
  /** World points the line locked onto. */
  locked: Point[];
  /** The piece used as reference for snapping. */
  pieceId?: string;
}

/**
 * Refines a rough stroke: the line's entry/exit points on the topmost touched piece lock onto
 * nearby vertices or grid marks (within `radius` units). Angle snaps to 0/45/90/135° in the
 * piece's frame when nothing else locks. Stroke extent is preserved.
 */
export function snapCutLine(pieces: readonly Piece[], a: Point, b: Point, radius: number): CutSnap {
  const len = dist(a, b);
  if (len < CUT_RULES.minStroke) return { a, b, locked: [] };
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    const sa = invertPoint(piece.transform, a);
    const sb = invertPoint(piece.transform, b);
    const chords = linePolygonChords(piece.shape, sa, sb).filter((c) => c.length >= CUT_RULES.minChord);
    const e = radius / len;
    const touching = chords.filter((c) => c.t1 > -e && c.t0 < 1 + e);
    if (touching.length === 0) continue;

    const entry = touching[0].p0;
    const exit = touching[touching.length - 1].p1;
    const cands = cutSnapCandidates(piece.shape);
    const pick = (q: Point): Point | null => {
      let best: Point | null = null;
      let bestScore = Infinity;
      for (const c of cands) {
        const d = dist(c.p, q);
        const limit = c.vertex ? radius : radius * 0.75;
        const score = c.vertex ? d * 0.8 : d;
        if (d <= limit && score < bestScore) {
          bestScore = score;
          best = c.p;
        }
      }
      return best;
    };
    let pa = pick(entry);
    let pb = pick(exit);
    if (pa && pb) {
      // Both locks must still define a line THROUGH the wood (not along an edge).
      const valid =
        dist(pa, pb) >= CUT_RULES.minChord &&
        linePolygonChords(piece.shape, pa, pb).some((c) => c.length >= CUT_RULES.minChord);
      if (!valid) {
        if (dist(pa, entry) <= dist(pb, exit)) pb = null;
        else pa = null;
      }
    }

    let la: Point;
    let lb: Point;
    if (pa && pb) {
      la = pa;
      lb = pb;
    } else {
      // Angle snap about the locked point (or the stroke midpoint) in plank frame.
      const pivot = pa ?? pb ?? [(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2];
      let ang = (Math.atan2(sb[1] - sa[1], sb[0] - sa[0]) * 180) / Math.PI;
      const snapped = Math.round(ang / 45) * 45;
      if (Math.abs(ang - snapped) < 4) ang = snapped;
      const [c, s] = cosSinDeg(ang);
      la = pivot;
      lb = [pivot[0] + c, pivot[1] + s];
    }
    // Safety net: a snapped line must still pass through the wood; otherwise don't snap.
    if (!linePolygonChords(piece.shape, la, lb).some((c) => c.length >= CUT_RULES.minChord)) {
      return { a, b, locked: [], pieceId: piece.id };
    }
    // Re-project the user's stroke ends onto the refined line to preserve extent.
    const dx = lb[0] - la[0];
    const dy = lb[1] - la[1];
    const l2 = dx * dx + dy * dy;
    const proj = (q: Point): Point => {
      const t = ((q[0] - la[0]) * dx + (q[1] - la[1]) * dy) / l2;
      return [la[0] + t * dx, la[1] + t * dy];
    };
    // Keep stroke direction consistent with the user's drag.
    const na = proj(sa);
    const nb = proj(sb);
    const locked = [pa, pb].filter((p): p is Point => p !== null).map((p) => applyTransform(piece.transform, p));
    return {
      a: applyTransform(piece.transform, na),
      b: applyTransform(piece.transform, nb),
      locked,
      pieceId: piece.id,
    };
  }
  return { a, b, locked: [] };
}

// ---------------------------------------------------------------------------------------
// Placement
// ---------------------------------------------------------------------------------------

export function snapAngle(deg: number, step = 15): number {
  return normalizeDeg(Math.round(deg / step) * step);
}

export interface PlacementSnap {
  transform: Transform;
  snapped: boolean;
}

/**
 * Translates the piece so its nearest vertex lands exactly on a nearby target vertex or
 * a vertex of another piece (within `radius` units).
 */
export function snapPlacement(
  piece: Piece,
  transform: Transform,
  others: readonly Piece[],
  target: readonly Polygon[],
  radius: number,
): PlacementSnap {
  const verts = worldPolygon(piece, transform);
  const cands: Point[] = [];
  for (const t of target) cands.push(...t);
  for (const o of others) if (o.id !== piece.id) cands.push(...worldPolygon(o));
  let best: { dx: number; dy: number; d: number } | null = null;
  for (const v of verts) {
    for (const c of cands) {
      const d = dist(v, c);
      if (d <= radius && (!best || d < best.d)) best = { dx: c[0] - v[0], dy: c[1] - v[1], d };
    }
  }
  if (!best) return { transform, snapped: false };
  return { transform: { ...transform, tx: transform.tx + best.dx, ty: transform.ty + best.dy }, snapped: true };
}

/**
 * Transform that (optionally flips and) rotates the piece to `rot` and puts plank-frame point
 * `anchor` on world point `to`.
 */
export { placeByAnchor } from '../geometry/transforms';

export function findPieceByPlankPoint(pieces: readonly Piece[], p: Point): Piece | undefined {
  return pieces.find((pc) => pointInPolygon(p, pc.shape) && !pointOnBoundary(p, pc.shape));
}

/** Total wood on the bench at the start (all planks). */
export function plankArea(level: LevelDef): number {
  return [level.plank, ...(level.extraPlanks ?? [])].reduce((s, p) => s + area(p.shape), 0);
}

// ---------------------------------------------------------------------------------------
// Level mechanics (chapters 8–13): the level-aware cutting entry points used by the engine
// and the solution runner alike, so gameplay and verification can't disagree.
// ---------------------------------------------------------------------------------------

function reflect(m: MirrorDef, p: Point): Point {
  return 'x' in m ? [2 * m.x - p[0], p[1]] : [p[0], 2 * m.y - p[1]];
}

const samePoint = (p: Point, q: Point) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;

/** Mirror: the second outcome continues from the first; together they fail only if both did. */
function mergeOutcomes(first: CutOutcome, second: CutOutcome): CutOutcome {
  if (!second.ok) return first;
  if (!first.ok) return second;
  return {
    ok: true,
    pieces: second.pieces,
    cuts: first.cuts + second.cuts,
    splitPieceIds: [...first.splitPieceIds, ...second.splitPieceIds],
    newPieceIds: [...first.newPieceIds, ...second.newPieceIds],
    chords: [...first.chords, ...second.chords],
    sourceChords: [...first.sourceChords, ...second.sourceChords],
    sprung: [...first.sprung, ...second.sprung],
  };
}

/** Lathe: jigsaw and chisel may not touch mounted stock either. */
function offLathe(pieces: readonly Piece[], res: CutOutcome): CutOutcome {
  if (res.ok && res.splitPieceIds.some((id) => pieces.find((p) => p.id === id)?.mounted)) return { ok: false, reason: 'on-lathe' };
  return res;
}

/** Saw stroke a→b (world) with the level's rules: lathe stock refused, warped boards spring, mirror repeats it. */
export function sawCut(level: LevelDef, pieces: readonly Piece[], a: Point, b: Point, nextId: () => string, extension?: number): CutOutcome {
  const opts: CutOptions = { extension, spring: level.warp?.angle };
  if (level.lathe) {
    opts.skip = (p) => !!p.mounted;
    opts.skipped = 'on-lathe';
  }
  const first = cutPieces(pieces, a, b, nextId, opts);
  if (!level.mirror) return first;
  const ma = reflect(level.mirror, a);
  const mb = reflect(level.mirror, b);
  if ((samePoint(ma, a) && samePoint(mb, b)) || (samePoint(ma, b) && samePoint(mb, a))) return first;
  return mergeOutcomes(first, cutPieces(first.ok ? first.pieces : pieces, ma, mb, nextId, opts));
}

/** Jigsaw path (world) with the level's rules (lathe, warp, mirror as for the saw). */
export function jigsawCut(level: LevelDef, pieces: readonly Piece[], path: readonly Point[], nextId: () => string, extension?: number): CutOutcome {
  const opts = { extension, spring: level.warp?.angle };
  const first = offLathe(pieces, jigsawPieces(pieces, path, nextId, opts));
  if (!level.mirror) return first;
  const m = level.mirror;
  const base = first.ok ? first.pieces : pieces;
  return mergeOutcomes(first, offLathe(base, jigsawPieces(base, path.map((p) => reflect(m, p)), nextId, opts)));
}

/** Chisel tap (world) with the level's notch shape; lathe stock is refused. */
export function chiselCut(level: LevelDef, pieces: readonly Piece[], at: Point, radius: number, nextId: () => string): CutOutcome {
  const flare = level.notch === 'dovetail' ? CUT_RULES.dovetailFlare : 0;
  return offLathe(pieces, chiselPieces(pieces, at, radius, nextId, flare));
}

/** Lathe Turn: everything mounted turns `times` steps clockwise about the centre. Null when nothing is mounted. */
export function latheTurn(pieces: readonly Piece[], lathe: LatheDef, times = 1): Piece[] | null {
  if (!pieces.some((p) => p.mounted)) return null;
  return pieces.map((p) => (p.mounted ? { ...p, transform: rotateAbout(p.transform, lathe.step * times, lathe.centre) } : p));
}

/** The lathe angle (degrees, [0, 360)) shown by the spindle: the rotation of the stock still mounted. */
export function latheAngle(pieces: readonly Piece[]): number {
  return pieces.find((p) => p.mounted)?.transform.rot ?? 0;
}

function touches(piece: Piece, p: Point): boolean {
  const local = invertPoint(piece.transform, p);
  return pointInPolygon(local, piece.shape) || pointOnBoundary(local, piece.shape, 1e-7);
}

/**
 * Lathe Cut: saws along each fixed line in turn, cutting only mounted stock. New pieces that no longer
 * touch the centre fall off: pushed straight out from the centre until clear of the stock's swing.
 * The stock stays on top of the stack.
 */
export function latheCut(pieces: readonly Piece[], lathe: LatheDef, nextId: () => string): CutOutcome {
  if (!pieces.some((p) => p.mounted)) return { ok: false, reason: 'lathe-empty' };
  let res: CutOutcome = { ok: false, reason: 'missed' };
  const c = lathe.centre;
  // Mounted stock is only ever turned about the centre, so a saw line in its own frame is the authored line
  // turned back by the stock's angle. Computed directly (no inversion of the accumulated transform, no
  // rounding), rim vertices the line passes through land within float noise of it and get snapped onto it.
  const back = (p: Piece, q: Point): Point => {
    const [cs, sn] = cosSinDeg(-p.transform.rot);
    const x = q[0] - c[0];
    const y = q[1] - c[1];
    return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs];
  };
  for (const [a, b] of lathe.saw) {
    const localLine = (p: Piece): [Point, Point] => [back(p, a), back(p, b)];
    const next = cutPieces(res.ok ? res.pieces : pieces, a, b, nextId, { skip: (p) => !p.mounted, localLine });
    res = res.ok ? mergeOutcomes(res, next) : next;
  }
  if (!res.ok) return res;
  const fresh = new Set(res.newPieceIds);
  const falls = (p: Piece) => p.mounted && fresh.has(p.id) && !touches(p, c);
  let reach = 0;
  for (const p of res.pieces) if (p.mounted && !falls(p)) for (const v of worldPolygon(p)) reach = Math.max(reach, dist(v, c));
  const out = res.pieces.map((p): Piece => {
    if (!falls(p)) return p;
    const g = worldCentroid(p);
    const len = dist(g, c) || 1;
    const ux = (g[0] - c[0]) / len;
    const uy = (g[1] - c[1]) / len;
    let near = Infinity;
    for (const [x, y] of worldPolygon(p)) near = Math.min(near, (x - c[0]) * ux + (y - c[1]) * uy);
    const push = Math.max(0, reach + CUT_RULES.releaseGap - near);
    const moved: Piece = { ...p, transform: clampToBoard(p, { ...p.transform, tx: p.transform.tx + ux * push, ty: p.transform.ty + uy * push }) };
    delete moved.mounted;
    return moved;
  });
  return { ...res, pieces: [...out.filter((p) => !p.mounted), ...out.filter((p) => p.mounted)] };
}

/** Conveyor: how far (x) a belt piece travels in `dt` seconds, including the wrap-around jump. */
export function beltShift(conveyor: ConveyorDef, belt: NonNullable<Piece['belt']>, dt: number): number {
  const span = BOARD.width + 2 * BELT_MARGIN;
  const x = belt.x + conveyor.lanes[belt.lane].speed * dt;
  return ((((x + BELT_MARGIN) % span) + span) % span) - BELT_MARGIN - belt.x;
}

/** Conveyor: every belt piece after the belt runs `dt` seconds. */
export function advanceBelt(pieces: Piece[], conveyor: ConveyorDef, dt: number): Piece[] {
  if (!dt) return pieces;
  return pieces.map((p) => {
    if (!p.belt) return p;
    const s = beltShift(conveyor, p.belt, dt);
    return { ...p, transform: { ...p.transform, tx: p.transform.tx + s }, belt: { lane: p.belt.lane, x: p.belt.x + s } };
  });
}
