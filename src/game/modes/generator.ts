/**
 * Seeded puzzle generator for Commissions, Time attack and Rush.
 *
 * Puzzles are built in reverse: cut a plank on the 0.5 lattice, then place the pieces to form
 * the target, so every puzzle ships with a solution. Every candidate is replayed through the
 * real gameplay rules (`runSolution`) and only accepted when it solves at exactly par.
 * Pure and deterministic per (seed, difficulty, options).
 */
import { createInitialPieces, cutPieces, type Piece } from '../engine/rules';
import { runSolution } from '../engine/solutionRunner';
import { area, centroid } from '../geometry/area';
import { intersect, regionsArea, toPC, unionAll } from '../geometry/boolean';
import { bounds, cleanPolygon, dist, rect } from '../geometry/polygon';
import { applyTransform, transformPolygon, type Transform } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { LevelDef, Material, SolutionStep } from '../levels/levelTypes';
import { mulberry32 } from '../util/prng';

type Recipe = 'cutout' | 'rearrange';

interface GenOptions {
  /** Force a recipe (default: by difficulty). */
  recipe?: Recipe;
  /** Exactly one cut (Rush). Implies the cut-out recipe. */
  oneCut?: boolean;
  /** Exact number of cuts (overrides the difficulty curve; the Weekly Boss Plank uses 4). */
  cuts?: number;
  /** Level display name. */
  name?: string;
  /** Level id (default `gen-<seed>`). */
  id?: string;
}

export interface Generated {
  level: LevelDef;
  recipe: Recipe;
  /** Every piece is used: no offcuts. */
  zeroWaste: boolean;
}

type Rng = () => number;
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
/** Random multiple of 0.5 in [lo, hi]. */
const half = (r: Rng, lo: number, hi: number) => lo + 0.5 * int(r, 0, Math.max(0, Math.round((hi - lo) * 2)));
const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

const MIN_AREA = 0.5;
const MIN_THIN = 0.1; // area / longest-diagonal²: rejects slivers
const MATERIALS: Material[] = ['oak', 'walnut', 'pine'];
/** Upper board area for targets. */
const TARGET = { x0: 0.5, x1: 11.5, y0: 0.5, y1: 9 };

function diameter(poly: Polygon): number {
  let d = 0;
  for (let i = 0; i < poly.length; i++) for (let j = i + 1; j < poly.length; j++) d = Math.max(d, dist(poly[i], poly[j]));
  return d;
}

function goodPiece(shape: Polygon): boolean {
  const a = area(shape);
  const d = diameter(shape);
  return a >= MIN_AREA && a / (d * d) >= MIN_THIN;
}

/** Boundary points of a convex polygon that lie on the 0.5 lattice (vertices included). */
function latticePoints(poly: Polygon): Point[] {
  const out: Point[] = [];
  const on = (v: number) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-6;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    out.push(a);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const [s, e] = horizontal ? [a[0], b[0]] : [a[1], b[1]];
    const lo = Math.min(s, e);
    const hi = Math.max(s, e);
    for (let v = Math.floor(lo * 2) / 2 + 0.5; v < hi - 1e-9; v += 0.5) {
      if (v <= lo + 1e-9) continue;
      const t = (v - s) / (e - s);
      const o = horizontal ? a[1] + t * dy : a[0] + t * dx;
      if (on(o)) out.push(horizontal ? [v, Math.round(o * 2) / 2] : [Math.round(o * 2) / 2, v]);
    }
  }
  return out;
}

interface CutResult {
  pieces: Piece[];
  steps: SolutionStep[];
  cuts: number;
  /** Index of the piece the last cut produced from the focus (cut-out). */
  focus: number;
}

/**
 * Applies `n` lattice cuts. With `chase` every later cut splits the current focus piece (the
 * future target), so no cut is wasted; otherwise each cut splits a random large piece.
 */
function makeCuts(r: Rng, plank: Polygon, material: Material, n: number, chase: boolean): CutResult | null {
  let pieces = createInitialPieces({ plank: { shape: plank, material } } as LevelDef);
  const steps: SolutionStep[] = [];
  let focusId = pieces[0].id;
  let counter = 1;
  for (let k = 0; k < n; k++) {
    const candidates = chase ? pieces.filter((p) => p.id === focusId) : pieces.filter((p) => area(p.shape) >= 2);
    if (!candidates.length) return null;
    let done = false;
    for (let tries = 0; tries < 24 && !done; tries++) {
      const target = pick(r, candidates);
      const pts = latticePoints(target.shape);
      const p = pick(r, pts);
      const q = pick(r, pts);
      if (dist(p, q) < 1) continue;
      const res = cutPieces(pieces, p, q, () => `g${counter++}`);
      if (!res.ok || res.cuts !== 1 || !res.pieces.every((pc) => goodPiece(pc.shape))) continue;
      pieces = res.pieces;
      steps.push({ type: 'cut', from: p, to: q });
      if (chase) focusId = pick(r, res.newPieceIds);
      done = true;
    }
    if (!done) return null;
  }
  return { pieces, steps, cuts: n, focus: pieces.findIndex((p) => p.id === focusId) };
}

const rot90 = (deg: number): Transform => ({ rot: deg, tx: 0, ty: 0 });

function moveStep(piece: Piece, t: Transform): SolutionStep {
  const anchor = piece.shape[0];
  return { type: 'move', pick: centroid(piece.shape), rotate: t.rot, anchor, to: applyTransform(t, anchor) };
}

function perimeter(poly: Polygon): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]);
  return s;
}

function planFor(r: Rng, difficulty: number, recipe: Recipe, oneCut: boolean, forced?: number) {
  const w = half(r, 4, 8);
  const h = half(r, 2.5, 5.5);
  const plank = rect(half(r, 0.5, 11.5 - w), half(r, 9.5, 17.5 - h), w, h);
  const d = difficulty;
  let cuts: number;
  if (forced) cuts = forced;
  else if (oneCut) cuts = 1;
  else if (recipe === 'cutout') cuts = d < 3 ? 1 : d < 6 ? int(r, 1, 2) : int(r, 2, 3);
  else cuts = d < 5 ? 1 : d < 7 ? int(r, 1, 2) : 2;
  const rots = d < 3 ? [0] : d < 4.5 && recipe === 'rearrange' ? [0, 180] : [0, 90, 180, 270];
  return { plank, cuts, rots, material: pick(r, MATERIALS) };
}

interface Draft {
  steps: SolutionStep[];
  target: Polygon[];
  cuts: number;
  plank: Polygon;
  material: Material;
  zeroWaste: boolean;
}

function cutout(r: Rng, difficulty: number, oneCut: boolean, forced?: number): Draft | null {
  const { plank, cuts, rots, material } = planFor(r, difficulty, 'cutout', oneCut, forced);
  const made = makeCuts(r, plank, material, cuts, true);
  if (!made) return null;
  const piece = made.pieces[made.focus];
  const rot = pick(r, rots);
  const rb = bounds(transformPolygon(rot90(rot), piece.shape));
  const bw = rb.maxX - rb.minX;
  const bh = rb.maxY - rb.minY;
  if (bw > TARGET.x1 - TARGET.x0 || bh > TARGET.y1 - TARGET.y0) return null;
  const t: Transform = {
    rot,
    tx: half(r, TARGET.x0, TARGET.x1 - bw) - rb.minX,
    ty: half(r, TARGET.y0, TARGET.y1 - bh) - rb.minY,
  };
  return {
    steps: [...made.steps, moveStep(piece, t)],
    target: [cleanPolygon(transformPolygon(t, piece.shape))],
    cuts,
    plank,
    material,
    zeroWaste: false,
  };
}

function rearrange(r: Rng, difficulty: number, forced?: number): Draft | null {
  const { plank, cuts, rots, material } = planFor(r, difficulty, 'rearrange', false, forced);
  const made = makeCuts(r, plank, material, cuts, false);
  if (!made) return null;
  const pieces = [...made.pieces].sort((a, b) => area(b.shape) - area(a.shape));
  const placed: Polygon[] = [];
  const transforms: Transform[] = [];
  for (const piece of pieces) {
    let found: Transform | null = null;
    if (!placed.length) found = rot90(pick(r, rots));
    for (let tries = 0; tries < 40 && !found; tries++) {
      const rot = pick(r, rots);
      const base = rot90(rot);
      const v = applyTransform(base, pick(r, piece.shape));
      const u = pick(r, placed.flat());
      const t: Transform = { rot, tx: u[0] - v[0], ty: u[1] - v[1] };
      const poly = transformPolygon(t, piece.shape);
      if (placed.some((o) => regionsArea(intersect(toPC(poly), toPC(o))) > 1e-6)) continue;
      const merged = unionAll([...placed, poly]);
      if (merged.length !== 1 || merged[0].holes.length) continue;
      // Pieces must share an edge, not just touch at a corner.
      const shared = [...placed, poly].reduce((s, p) => s + perimeter(p), 0) - perimeter(merged[0].outer);
      if (shared < 0.9) continue;
      found = t;
    }
    if (!found) return null;
    transforms.push(found);
    placed.push(transformPolygon(found, piece.shape));
  }
  const union = unionAll(placed);
  if (union.length !== 1 || union[0].holes.length) return null;
  const outline = union[0].outer;
  const ub = bounds(outline);
  const bw = ub.maxX - ub.minX;
  const bh = ub.maxY - ub.minY;
  if (bw > TARGET.x1 - TARGET.x0 || bh > TARGET.y1 - TARGET.y0) return null;
  // Compact outlines only (no spiders), and never just the plank again.
  if (area(outline) / (bw * bh) < 0.45 || outline.length > 12) return null;
  const pb = bounds(plank);
  const pw = pb.maxX - pb.minX;
  const ph = pb.maxY - pb.minY;
  const sameBox = (Math.abs(bw - pw) < 1e-6 && Math.abs(bh - ph) < 1e-6) || (Math.abs(bw - ph) < 1e-6 && Math.abs(bh - pw) < 1e-6);
  if (outline.length <= 4 && sameBox) return null;
  const dx = half(r, TARGET.x0, TARGET.x1 - bw) - ub.minX;
  const dy = half(r, TARGET.y0, TARGET.y1 - bh) - ub.minY;
  const final = transforms.map((t) => ({ ...t, tx: t.tx + dx, ty: t.ty + dy }));
  return {
    steps: [...made.steps, ...pieces.map((p, i) => moveStep(p, final[i]))],
    target: [outline.map(([x, y]) => [x + dx, y + dy] as Point)],
    cuts,
    plank,
    material,
    zeroWaste: true,
  };
}

function pickRecipe(r: Rng, d: number, opts: GenOptions): Recipe {
  if (opts.oneCut) return 'cutout';
  if (opts.recipe) return opts.recipe;
  if (d < 2.5) return 'cutout';
  return r() < (d < 5 ? 0.5 : 0.3) ? 'cutout' : 'rearrange';
}

/** Whether a puzzle is the built-in fallback (every random attempt failed). */
export const isFallback = (g: Generated) => g.level.plank.shape.length === 4 && g.level.parCuts === 1 && g.level.hint.startsWith('Saw straight down');

/** Guaranteed-valid fallback if every random attempt fails (never expected). */
function fallback(seed: number, opts: GenOptions): Generated {
  const plank = rect(3, 12, 6, 3);
  const level: LevelDef = {
    id: opts.id ?? `gen-${seed}`,
    name: opts.name ?? 'Commission',
    difficulty: 1,
    objective: 'Cut out the shape and place it on the outline.',
    hint: 'Saw straight down the middle, then lift one half onto the outline.',
    plank: { shape: plank, material: 'oak' },
    target: [rect(3, 4, 3, 3)],
    parCuts: 1,
    solution: [
      { type: 'cut', from: [6, 12], to: [6, 15] },
      { type: 'move', pick: [4.5, 13.5], anchor: [3, 12], to: [3, 4] },
    ],
  };
  return { level, recipe: 'cutout', zeroWaste: false };
}

export function generatePuzzle(seed: number, difficulty: number, opts: GenOptions = {}): Generated {
  const r = mulberry32(seed);
  const d = Math.min(10, Math.max(1, difficulty));
  const recipe = pickRecipe(r, d, opts);
  const id = opts.id ?? `gen-${seed >>> 0}`;
  for (let attempt = 0; attempt < 80; attempt++) {
    let draft: Draft | null = null;
    try {
      draft = recipe === 'cutout' ? cutout(r, d, !!opts.oneCut, opts.cuts) : rearrange(r, d, opts.cuts);
    } catch {
      continue; // a degenerate boolean operation on an unlucky candidate: try the next one
    }
    if (!draft) continue;
    const level: LevelDef = {
      id,
      name: opts.name ?? (recipe === 'cutout' ? 'Cut-out' : 'Rebuild'),
      difficulty: Math.round(d * 2) / 2,
      objective: recipe === 'cutout' ? 'Cut the piece from the plank and set it on the outline.' : 'Rebuild the plank as this shape. Leave nothing on the bench.',
      hint: recipe === 'cutout' ? 'Saw along the outline’s edges, then move the piece up.' : 'Cut the plank into a few pieces and fit them together, turning them as needed.',
      plank: { shape: draft.plank, material: draft.material },
      target: draft.target,
      parCuts: draft.cuts,
      solution: draft.steps,
    };
    const run = runSolution(level);
    if (run.errors.length === 0 && run.report.solved && run.cuts === level.parCuts) {
      return { level, recipe, zeroWaste: draft.zeroWaste };
    }
  }
  return fallback(seed, opts);
}
