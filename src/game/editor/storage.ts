/**
 * Custom levels in localStorage under their own key. Stored data is untrusted: the loader
 * rebuilds every level from validated fields only (never spreads parsed objects), caps sizes
 * and counts, and never throws.
 */
import { normalizeDeg } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import { BOARD, type SolutionStep } from '../levels/levelTypes';
import { cleanName, MATERIALS, MAX_LEVELS, MAX_VERTICES, type CustomLevel, type CustomMaterial } from './model';
import { shapeProblems } from './validate';

export const STORAGE_KEY = 'cutwise.custom.v1';
const VERSION = 1;
const MAX_BYTES = 1_000_000;
const MAX_STEPS = 80;
/** Solution coordinates may leave the board a little (long saw strokes, pieces mid-move). */
const REACH = 40;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

function point(v: unknown, lo: [number, number], hi: [number, number]): Point | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const x = num(v[0], lo[0], hi[0]);
  const y = num(v[1], lo[1], hi[1]);
  return x === null || y === null ? null : [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6];
}

/** A drawn polygon: on-board half-unit grid points, simple, 3..MAX_VERTICES corners. */
function polygon(v: unknown): Polygon | null {
  if (!Array.isArray(v) || v.length < 3 || v.length > MAX_VERTICES) return null;
  const pts: Point[] = [];
  for (const q of v) {
    const p = point(q, [0, 0], [BOARD.width, BOARD.height]);
    if (!p || p[0] * 2 !== Math.round(p[0] * 2) || p[1] * 2 !== Math.round(p[1] * 2)) return null;
    pts.push(p);
  }
  return shapeProblems(pts).length ? null : pts;
}

function step(v: unknown): SolutionStep | null {
  if (!isObj(v)) return null;
  const lo: [number, number] = [-REACH, -REACH];
  const hi: [number, number] = [REACH, REACH];
  if (v.type === 'cut') {
    const from = point(v.from, lo, hi);
    const to = point(v.to, lo, hi);
    return from && to ? { type: 'cut', from, to } : null;
  }
  if (v.type === 'move') {
    const pick = point(v.pick, lo, hi);
    const anchor = point(v.anchor, lo, hi);
    const to = point(v.to, lo, hi);
    const rot = v.rotate === undefined ? 0 : num(v.rotate, -720, 720);
    return pick && anchor && to && rot !== null ? { type: 'move', pick, rotate: normalizeDeg(rot), anchor, to } : null;
  }
  return null;
}

function level(v: unknown): CustomLevel | null {
  if (!isObj(v)) return null;
  const id = typeof v.id === 'string' && /^[a-z0-9]{1,40}$/.test(v.id) ? v.id : null;
  const plank = polygon(v.plank);
  const target = polygon(v.target);
  if (!id || !plank || !target) return null;
  const material: CustomMaterial = MATERIALS.find((m) => m === v.material) ?? 'oak';
  const steps = Array.isArray(v.solution) ? v.solution.slice(0, MAX_STEPS).map(step) : [];
  const solution = steps.every((s): s is SolutionStep => s !== null) ? (steps as SolutionStep[]) : [];
  const parCuts = Math.round(num(v.parCuts, 0, 40) ?? 0);
  // A verified flag is only believed alongside a solution and a par; playing re-checks it for real.
  const verified = v.verified === true && solution.length > 0 && parCuts >= 1;
  return {
    id,
    name: typeof v.name === 'string' ? cleanName(v.name) : '',
    material,
    plank,
    target,
    verified,
    parCuts: verified ? parCuts : 0,
    solution: verified ? solution : [],
    best: Math.round(num(v.best, 0, 5000) ?? 0),
    updated: Math.round(num(v.updated, 0, 8.64e15) ?? 0),
  };
}

/** Rebuilds a clean level list from anything. */
export function sanitizeLevels(raw: unknown): CustomLevel[] {
  if (!isObj(raw) || raw.v !== VERSION || !Array.isArray(raw.levels)) return [];
  const seen = new Set<string>();
  const out: CustomLevel[] = [];
  for (const item of raw.levels.slice(0, MAX_LEVELS * 2)) {
    const l = level(item);
    if (!l || seen.has(l.id)) continue;
    seen.add(l.id);
    out.push(l);
    if (out.length >= MAX_LEVELS) break;
  }
  return out;
}

export function loadLevels(): CustomLevel[] {
  try {
    const text = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!text || text.length > MAX_BYTES) return [];
    return sanitizeLevels(JSON.parse(text));
  } catch {
    return [];
  }
}

export function persistLevels(levels: readonly CustomLevel[]): boolean {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ v: VERSION, levels }));
    return true;
  } catch {
    return false;
  }
}
