/**
 * Puzzle validation: does a set of placed pieces (world-space polygons) reproduce the
 * target silhouette? Area-based boolean geometry is the single source of truth — there
 * are no visual heuristics.
 *
 * Coverage, position, rotation and alignment are all captured by the symmetric difference
 * between the assembled material and the target: a piece that is misplaced or wrongly
 * rotated leaves target area uncovered (missing) and puts material outside (extra).
 */
import { area } from './area';
import { BooleanOpError, intersect, multiToPC, regionsArea, regionsToPC, unionAll, type Region } from './boolean';
import type { Polygon } from './types';

export interface ValidationOptions {
  /** Max missing / extra area, as a fraction of the target area. */
  coverageTolerance?: number;
  /** Max overlap between pieces, as a fraction of the target area. */
  overlapTolerance?: number;
  /** A piece counts as "placed" when at least this much of it (units²) lies on the target. */
  touchArea?: number;
}

export const DEFAULT_VALIDATION: Required<ValidationOptions> = {
  coverageTolerance: 0.015,
  overlapTolerance: 0.01,
  touchArea: 0.02,
};

/** `grain` and `knot` come from the workshop rules (engine/rules.ts `validateLevel`). */
export type ValidationIssue = 'missing' | 'extra' | 'overlap' | 'empty' | 'error' | 'grain' | 'knot';

export interface AssemblyReport {
  solved: boolean;
  targetArea: number;
  /** Total area of the pieces that touch the target. */
  usedArea: number;
  coveredArea: number;
  missingArea: number;
  extraArea: number;
  overlapArea: number;
  /** Indices (into the input array) of pieces that touch the target. */
  usedPieces: number[];
  issues: ValidationIssue[];
}

export function targetRegions(target: Polygon[]): Region[] {
  return unionAll(target);
}

export function validateAssembly(
  pieces: Polygon[],
  target: Polygon[],
  options: ValidationOptions = {},
): AssemblyReport {
  const opts = { ...DEFAULT_VALIDATION, ...options };
  const base: AssemblyReport = {
    solved: false,
    targetArea: 0,
    usedArea: 0,
    coveredArea: 0,
    missingArea: 0,
    extraArea: 0,
    overlapArea: 0,
    usedPieces: [],
    issues: [],
  };
  try {
    const tRegions = targetRegions(target);
    const tPC = regionsToPC(tRegions);
    const targetArea = regionsArea(tRegions);
    base.targetArea = targetArea;

    const usedPieces: number[] = [];
    pieces.forEach((p, i) => {
      if (p.length < 3) return;
      const inter = regionsArea(intersect(multiToPC([p]), tPC));
      if (inter > opts.touchArea) usedPieces.push(i);
    });
    base.usedPieces = usedPieces;
    if (usedPieces.length === 0) {
      return { ...base, missingArea: targetArea, issues: ['empty', 'missing'] };
    }

    const used = usedPieces.map((i) => pieces[i]);
    const usedArea = used.reduce((s, p) => s + area(p), 0);
    const union = unionAll(used);
    const unionArea = regionsArea(union);
    const covered = regionsArea(intersect(regionsToPC(union), tPC));

    const overlapArea = Math.max(0, usedArea - unionArea);
    const missingArea = Math.max(0, targetArea - covered);
    const extraArea = Math.max(0, unionArea - covered);

    const issues: ValidationIssue[] = [];
    const tol = opts.coverageTolerance * targetArea;
    if (missingArea > tol) issues.push('missing');
    if (extraArea > tol) issues.push('extra');
    if (overlapArea > opts.overlapTolerance * targetArea) issues.push('overlap');

    return {
      solved: issues.length === 0,
      targetArea,
      usedArea,
      coveredArea: covered,
      missingArea,
      extraArea,
      overlapArea,
      usedPieces,
      issues,
    };
  } catch (e) {
    if (e instanceof BooleanOpError) return { ...base, issues: ['error'] };
    throw e;
  }
}
