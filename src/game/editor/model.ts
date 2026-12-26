/**
 * Pure editor model: a custom level, a drawing layer and the operations on it.
 * No DOM, no storage; everything here is unit-testable.
 */
import { distToSegment, pointOnSegment, samePoint } from '../geometry/polygon';
import type { Point, Polygon } from '../geometry/types';
import { BOARD, type LevelDef, type Material, type SolutionStep } from '../levels/levelTypes';

export const GRID = 0.5;
export const MAX_VERTICES = 64;
export const MAX_LEVELS = 50;
export const MAX_NAME = 32;
export const MATERIALS: readonly Exclude<Material, 'log'>[] = ['oak', 'walnut', 'pine'];

export type CustomMaterial = (typeof MATERIALS)[number];

/** A level an author made. `solution`/`parCuts` are only trusted when `verified`. */
export interface CustomLevel {
  id: string;
  name: string;
  material: CustomMaterial;
  plank: Polygon;
  target: Polygon;
  verified: boolean;
  parCuts: number;
  solution: SolutionStep[];
  /** Best score from playing this level (0 = none). */
  best: number;
  updated: number;
}

/** One polygon being drawn: open while `closed` is false. */
export interface Layer {
  pts: Point[];
  closed: boolean;
}

export const EMPTY_LAYER: Layer = { pts: [], closed: false };

export const snap = (v: number): number => Math.round(v / GRID) * GRID;

export const clampToBoard = (p: Point): Point => [
  Math.min(BOARD.width, Math.max(0, snap(p[0]))),
  Math.min(BOARD.height, Math.max(0, snap(p[1]))),
];

export const vertexAt = (pts: readonly Point[], p: Point, tol: number): number => {
  let best = -1;
  let bestD = tol;
  pts.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

/** Add a point to an open layer (closing it on the first vertex) or insert one on an edge of a closed layer. */
export function addPoint(layer: Layer, p: Point): { layer: Layer; note: 'added' | 'closed' | 'inserted' | 'ignored' | 'full' } {
  const { pts } = layer;
  if (!layer.closed) {
    if (pts.length >= 3 && samePoint(p, pts[0])) return { layer: { pts, closed: true }, note: 'closed' };
    if (pts.length && samePoint(p, pts[pts.length - 1])) return { layer, note: 'ignored' };
    if (pts.length >= MAX_VERTICES) return { layer, note: 'full' };
    return { layer: { pts: [...pts, p], closed: false }, note: 'added' };
  }
  if (pts.length >= MAX_VERTICES) return { layer, note: 'full' };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (pointOnSegment(p, a, b) && !samePoint(p, a) && !samePoint(p, b)) {
      return { layer: { pts: [...pts.slice(0, i + 1), p, ...pts.slice(i + 1)], closed: true }, note: 'inserted' };
    }
  }
  return { layer, note: 'ignored' };
}

export function movePoint(layer: Layer, i: number, p: Point): Layer {
  if (i < 0 || i >= layer.pts.length || samePoint(layer.pts[i], p)) return layer;
  return { ...layer, pts: layer.pts.map((q, k) => (k === i ? p : q)) };
}

/** A closed shape keeps at least 3 vertices: returns null when the removal is refused. */
export function removePoint(layer: Layer, i: number): Layer | null {
  if (i < 0 || i >= layer.pts.length) return null;
  if (layer.closed && layer.pts.length <= 3) return null;
  return { ...layer, pts: layer.pts.filter((_, k) => k !== i) };
}

export function rectLayer(a: Point, b: Point): Layer | null {
  if (a[0] === b[0] || a[1] === b[1]) return null;
  const [x0, x1] = a[0] < b[0] ? [a[0], b[0]] : [b[0], a[0]];
  const [y0, y1] = a[1] < b[1] ? [a[1], b[1]] : [b[1], a[1]];
  return {
    closed: true,
    pts: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  };
}

/** Is p within `tol` of an edge of the closed layer? */
export const nearEdge = (pts: readonly Point[], p: Point, tol: number): boolean =>
  pts.some((a, i) => distToSegment(p, a, pts[(i + 1) % pts.length]) <= tol);

export const closedPolygon = (l: Layer): Polygon | null => (l.closed && l.pts.length >= 3 ? l.pts : null);

export const customLevelId = (): string => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const cleanName = (s: string): string => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_NAME);

/** The level as the game engine sees it. */
export function toLevelDef(c: Pick<CustomLevel, 'id' | 'name' | 'material' | 'plank' | 'target' | 'parCuts' | 'solution'>): LevelDef {
  return {
    id: `custom-${c.id}`,
    name: c.name || 'Untitled',
    difficulty: 5,
    objective: 'A level made in the workshop. Cut the plank and fill the outline.',
    hint: '',
    plank: { shape: c.plank.map((p) => [p[0], p[1]] as const), material: c.material },
    target: [c.target.map((p) => [p[0], p[1]] as const)],
    parCuts: Math.max(1, c.parCuts),
    solution: c.solution,
  };
}
