/**
 * Executes a level's authored solution with the same rules as gameplay. Used by tests to
 * prove each campaign level is solvable at par.
 */
import { validateAssembly, type AssemblyReport } from '../geometry/validation';
import type { LevelDef } from '../levels/levelTypes';
import { invertPoint } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import { createInitialPieces, cutPieces, findPieceByPlankPoint, placeByAnchor, worldPolygon, type Piece } from './rules';

export interface SolutionRun {
  pieces: Piece[];
  cuts: number;
  report: AssemblyReport;
  errors: string[];
}

export function runSolution(level: LevelDef): SolutionRun {
  let pieces = createInitialPieces(level);
  let cuts = 0;
  let n = 1;
  const errors: string[] = [];
  level.solution.forEach((step, i) => {
    if (step.type === 'cut') {
      const res = cutPieces(pieces, step.from, step.to, () => `p${n++}`);
      if (!res.ok) {
        errors.push(`step ${i}: cut rejected (${res.reason})`);
        return;
      }
      pieces = res.pieces;
      cuts += res.cuts;
    } else {
      const piece = findPieceByPlankPoint(pieces, step.pick);
      if (!piece) {
        errors.push(`step ${i}: no piece at ${step.pick.join(',')}`);
        return;
      }
      const transform = placeByAnchor(step.rotate ?? 0, step.anchor, step.to);
      pieces = pieces.map((p) => (p.id === piece.id ? { ...p, transform } : p));
    }
  });
  const report = validateAssembly(
    pieces.map((p) => worldPolygon(p)),
    level.target,
    level.validation,
  );
  return { pieces, cuts, report, errors };
}

/**
 * The actual saw lines of a level's intended solution, in ORIGINAL PLANK coordinates,
 * grouped per cut step (a stroke that crosses several pieces yields several chords).
 * Uses the same cutting rules as gameplay, so moved-then-cut pieces are handled exactly.
 */
export function solutionCutChords(level: LevelDef): [Point, Point][][] {
  let pieces = createInitialPieces(level);
  let n = 1;
  const groups: [Point, Point][][] = [];
  for (const step of level.solution) {
    if (step.type === 'cut') {
      const group: [Point, Point][] = [];
      const next: Piece[] = [];
      for (const piece of pieces) {
        const res = cutPieces([piece], step.from, step.to, () => `c${n++}`);
        if (!res.ok) {
          next.push(piece);
          continue;
        }
        next.push(...res.pieces);
        for (const [a, b] of res.chords) group.push([invertPoint(piece.transform, a), invertPoint(piece.transform, b)]);
      }
      pieces = next;
      if (group.length) groups.push(group);
    } else {
      const piece = findPieceByPlankPoint(pieces, step.pick);
      if (!piece) continue;
      const transform = placeByAnchor(step.rotate ?? 0, step.anchor, step.to);
      pieces = pieces.map((p) => (p.id === piece.id ? { ...p, transform } : p));
    }
  }
  return groups;
}
