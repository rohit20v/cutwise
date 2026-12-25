/**
 * Executes a level's authored solution with the same rules as gameplay. Used by tests to
 * prove each campaign level is solvable at par.
 */
import { validateAssembly, type AssemblyReport } from '../geometry/validation';
import type { LevelDef } from '../levels/levelTypes';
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
