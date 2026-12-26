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
  transformPolygon,
  type Transform,
} from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import { DEFAULT_VALIDATION, validateAssembly, type AssemblyReport, type ValidationIssue, type ValidationOptions } from '../geometry/validation';
import type { LevelDef, Material } from '../levels/levelTypes';

export interface Piece {
  id: string;
  /** Shape in original plank frame. */
  shape: Polygon;
  transform: Transform;
  material: Material;
  /** Whole knot outlines (same frame as `shape`) that overlap this piece. Drawn clipped to it. */
  knots?: Polygon[];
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
} as const;

/** Knots (whole outlines) that overlap `shape`; undefined when none. */
function knotsOn(knots: readonly Polygon[] | undefined, shape: Polygon): Polygon[] | undefined {
  const on = knots?.filter((k) => regionsArea(intersect(toPC(k), toPC(shape))) > 1e-9);
  return on?.length ? on : undefined;
}

/** A new piece cut from `parent`: same placement, material and (overlapping) knots. */
function offspring(parent: Piece, id: string, shape: Polygon): Piece {
  const child: Piece = { id, shape, transform: { ...parent.transform }, material: parent.material };
  const knots = knotsOn(parent.knots, shape);
  if (knots) child.knots = knots;
  return child;
}

/** One piece per plank: `p0` for the main plank, then `p1`, `p2`… for extra planks. */
export function createInitialPieces(level: LevelDef): Piece[] {
  return [level.plank, ...(level.extraPlanks ?? [])].map((plank, i) => {
    const shape = normalizeOrientation(plank.shape.map((p) => roundPoint(p)));
    const piece: Piece = { id: `p${i}`, shape, transform: { ...IDENTITY }, material: plank.material };
    const knots = knotsOn(level.knots, shape);
    if (knots) piece.knots = knots;
    return piece;
  });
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
  | 'same-piece';

export interface CutOptions {
  /** How far (units) the stroke may stop short of an edge and still count as crossing. */
  extension?: number;
  kerf?: number;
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
    }
  | { ok: false; reason: CutRejection };

interface CrossInfo {
  crossed: boolean;
  touched: boolean;
  /** Source-frame stroke endpoints. */
  sa: Point;
  sb: Point;
}

function strokeInfo(piece: Piece, a: Point, b: Point, extension: number): CrossInfo {
  // Round in source frame so snapped cuts land exactly on authored coordinates.
  const sa = roundPoint(invertPoint(piece.transform, a), 1e-6);
  const sb = roundPoint(invertPoint(piece.transform, b), 1e-6);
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
 * Applies a saw stroke from a to b (world). Every piece the stroke fully crosses is split
 * along the straight line; each split counts as one cut. Pieces only partially crossed are
 * left intact. The cut goes straight through the whole piece (like a real saw), so a single
 * line can produce three or more pieces from a concave board.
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
  let firstFailure: CutRejection | null = null;
  let anyTouched = false;

  for (const piece of pieces) {
    const info = strokeInfo(piece, a, b, extension);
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
    for (const c of res.chords) {
      chords.push([applyTransform(piece.transform, c.p0), applyTransform(piece.transform, c.p1)]);
      sourceChords.push([c.p0, c.p1]);
    }
    for (const shape of res.pieces) {
      const id = nextId();
      newPieceIds.push(id);
      out.push(offspring(piece, id, shape));
    }
  }

  if (splitPieceIds.length === 0) {
    return { ok: false, reason: firstFailure ?? (anyTouched ? 'not-across' : 'missed') };
  }
  return { ok: true, pieces: out, cuts: splitPieceIds.length, splitPieceIds, newPieceIds, chords, sourceChords };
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
  options: { extension?: number } = {},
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
  return {
    ok: true,
    pieces: pieces.flatMap((p) => (p === piece ? children : [p])),
    cuts: 1,
    splitPieceIds: [piece.id],
    newPieceIds,
    chords: sourceChords.map(([a, b]) => [applyTransform(piece.transform, a), applyTransform(piece.transform, b)]),
    sourceChords,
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
 * Chisel: removes an edge-aligned notch (CUT_RULES.notchSize square) at the edge of the topmost
 * piece near world point `at` (within `radius`). The chiselled wood becomes an offcut piece.
 * Counts as one cut.
 */
export function chiselPieces(pieces: readonly Piece[], at: Point, radius: number, nextId: () => string): CutOutcome {
  let failure: CutRejection = 'missed';
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    const local = roundPoint(invertPoint(piece.transform, at), 1e-6);
    const res = chiselNotch(piece.shape, local, {
      size: CUT_RULES.notchSize,
      grid: CUT_RULES.notchSize,
      radius,
      minArea: CUT_RULES.minPieceArea,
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
    const [e0, e1, e2, e3] = res.square;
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

/**
 * Chisel levels: a skipped notch must not pass as "close enough", so the coverage tolerance stays
 * below half a notch's area (the default 1.5% of a large target can exceed a whole 0.5 × 0.5 notch).
 */
function validationFor(level: LevelDef): ValidationOptions | undefined {
  if (!level.tools?.includes('chisel')) return level.validation;
  const targetArea = level.target.reduce((sum, poly) => sum + Math.abs(area(poly)), 0);
  const cap = (CUT_RULES.notchSize * CUT_RULES.notchSize) / 2 / targetArea;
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
export function placeByAnchor(rot: number, anchor: Point, to: Point, flip = false): Transform {
  const r = normalizeDeg(rot);
  const [c, s] = cosSinDeg(r);
  const x = flip ? -anchor[0] : anchor[0];
  const t: Transform = { rot: r, tx: to[0] - (x * c - anchor[1] * s), ty: to[1] - (x * s + anchor[1] * c) };
  if (flip) t.flip = true;
  return t;
}

export function findPieceByPlankPoint(pieces: readonly Piece[], p: Point): Piece | undefined {
  return pieces.find((pc) => pointInPolygon(p, pc.shape) && !pointOnBoundary(p, pc.shape));
}

/** Total wood on the bench at the start (all planks). */
export function plankArea(level: LevelDef): number {
  return [level.plank, ...(level.extraPlanks ?? [])].reduce((s, p) => s + area(p.shape), 0);
}
