/** Live validation of a drawn level. Returns plain-language issues; empty means ready to playtest. */
import { area } from '../geometry/area';
import { BooleanOpError, intersect, multiToPC, regionsArea } from '../geometry/boolean';
import { segmentIntersection } from '../geometry/intersections';
import { cross, dist, pointOnSegment } from '../geometry/polygon';
import type { Point, Polygon } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { MAX_VERTICES, type Layer } from './model';

export const MIN_PLANK_AREA = 1;
export const MIN_TARGET_AREA = 0.5;
const MIN_EDGE = 0.5;

export type LayerName = 'plank' | 'target';

export interface Issue {
  layer: LayerName | 'both';
  text: string;
}

/** Problems with a single polygon (empty when it is a usable simple polygon). */
export function shapeProblems(pts: readonly Point[]): string[] {
  const n = pts.length;
  if (n < 3) return ['needs at least 3 corners'];
  if (n > MAX_VERTICES) return [`has more than ${MAX_VERTICES} corners`];
  if (pts.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > BOARD.width || y > BOARD.height)) {
    return ['leaves the board'];
  }
  for (let i = 0; i < n; i++) {
    if (dist(pts[i], pts[(i + 1) % n]) < MIN_EDGE - 1e-9) return ['has two corners on the same spot or an edge shorter than half a unit'];
  }
  // Neighbouring edges may only fold back on each other (a spike of zero width).
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n];
    const q = pts[i];
    const r = pts[(i + 1) % n];
    if (Math.abs(cross(p, q, r)) < 1e-9 && (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]) < 0) return ['folds back on itself'];
  }
  // Non-neighbouring edges may neither cross nor touch.
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (segmentIntersection(a, b, c, d) || pointOnSegment(a, c, d) || pointOnSegment(b, c, d) || pointOnSegment(c, a, b) || pointOnSegment(d, a, b)) {
        return ['crosses itself'];
      }
    }
  }
  return [];
}

const label: Record<LayerName, string> = { plank: 'Plank', target: 'Target' };

export function validateDraft(plank: Layer, target: Layer): Issue[] {
  const issues: Issue[] = [];
  const shapes: Partial<Record<LayerName, Polygon>> = {};
  for (const [name, layer] of [['plank', plank], ['target', target]] as const) {
    if (!layer.closed) {
      issues.push({ layer: name, text: layer.pts.length ? `${label[name]} is not closed yet: click the first corner to close it` : `Draw the ${name}` });
      continue;
    }
    const problems = shapeProblems(layer.pts);
    for (const p of problems) issues.push({ layer: name, text: `${label[name]} ${p}` });
    if (problems.length) continue;
    const a = area(layer.pts);
    const min = name === 'plank' ? MIN_PLANK_AREA : MIN_TARGET_AREA;
    if (a < min) issues.push({ layer: name, text: `${label[name]} is too small (area ${a.toFixed(1)}, at least ${min})` });
    else shapes[name] = layer.pts;
  }
  const { plank: p, target: t } = shapes;
  if (p && t) {
    if (area(p) < area(t) - 1e-6) issues.push({ layer: 'both', text: `The plank (area ${fmt(area(p))}) is smaller than the target (area ${fmt(area(t))})` });
    try {
      if (regionsArea(intersect(multiToPC([p]), multiToPC([t]))) > 1e-6) issues.push({ layer: 'both', text: 'The plank and the target overlap: move one of them' });
    } catch (e) {
      if (!(e instanceof BooleanOpError)) throw e;
      issues.push({ layer: 'both', text: 'The plank and the target could not be compared' });
    }
  }
  return issues;
}

const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : v.toFixed(1));
