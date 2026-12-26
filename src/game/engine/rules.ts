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
import { linePolygonChords } from '../geometry/intersections';
import { dist, normalizeOrientation, pointInPolygon, pointOnBoundary, roundPoint } from '../geometry/polygon';
import { splitPolygonByLine, type SplitFailure } from '../geometry/splitting';
import {
  applyTransform,
  cosSinDeg,
  IDENTITY,
  invertPoint,
  normalizeDeg,
  transformPolygon,
  type Transform,
} from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { LevelDef, Material } from '../levels/levelTypes';

export interface Piece {
  id: string;
  /** Shape in original plank frame. */
  shape: Polygon;
  transform: Transform;
  material: Material;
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
} as const;

export function createInitialPieces(level: LevelDef): Piece[] {
  return [
    {
      id: 'p0',
      shape: normalizeOrientation(level.plank.shape.map((p) => roundPoint(p))),
      transform: { ...IDENTITY },
      material: level.plank.material,
    },
  ];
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

export type CutRejection = 'too-short' | 'missed' | 'not-across' | SplitFailure;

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
      out.push({ id, shape, transform: { ...piece.transform }, material: piece.material });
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
};

// ---------------------------------------------------------------------------------------
// Cut snapping
// ---------------------------------------------------------------------------------------

/** Points on a piece outline (plank frame) a cut can lock onto: vertices and 0.5-unit grid marks. */
export function cutSnapCandidates(shape: Polygon, step = 0.5): { p: Point; vertex: boolean }[] {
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
  return { transform: { rot: transform.rot, tx: transform.tx + best.dx, ty: transform.ty + best.dy }, snapped: true };
}

/** Transform that rotates the piece to `rot` and puts plank-frame point `anchor` on world point `to`. */
export function placeByAnchor(rot: number, anchor: Point, to: Point): Transform {
  const r = normalizeDeg(rot);
  const [c, s] = cosSinDeg(r);
  return { rot: r, tx: to[0] - (anchor[0] * c - anchor[1] * s), ty: to[1] - (anchor[0] * s + anchor[1] * c) };
}

export function findPieceByPlankPoint(pieces: readonly Piece[], p: Point): Piece | undefined {
  return pieces.find((pc) => pointInPolygon(p, pc.shape) && !pointOnBoundary(p, pc.shape));
}

export function plankArea(level: LevelDef): number {
  return area(level.plank.shape);
}
