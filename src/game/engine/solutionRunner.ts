/**
 * Executes a level's authored solution with the same rules as gameplay. Used by tests to
 * prove each campaign level is solvable at par.
 */
import type { AssemblyReport } from '../geometry/validation';
import type { LevelDef, SolutionStep } from '../levels/levelTypes';
import type { Point } from '../geometry/types';
import {
  chiselPieces,
  createInitialPieces,
  cutPieces,
  findPieceByPlankPoint,
  gluePieces,
  hitTestPieces,
  jigsawPieces,
  placeByAnchor,
  validateLevel,
  type Piece,
} from './rules';

/** Tap radius (units) used for authored chisel steps. */
export const SOLUTION_TAP_RADIUS = 0.2;

export interface SolutionRun {
  pieces: Piece[];
  cuts: number;
  report: AssemblyReport;
  errors: string[];
}

type StepResult = { ok: true; pieces: Piece[]; cuts: number; chords: [Point, Point][] } | { ok: false; error: string };

/** Applies one authored step. `chords` are the sawn lines in ORIGINAL PLANK coordinates. */
function applyStep(pieces: Piece[], step: SolutionStep, nextId: () => string): StepResult {
  switch (step.type) {
    case 'cut':
    case 'jigsaw':
    case 'chisel': {
      const res =
        step.type === 'cut'
          ? cutPieces(pieces, step.from, step.to, nextId)
          : step.type === 'jigsaw'
            ? jigsawPieces(pieces, step.path, nextId)
            : chiselPieces(pieces, step.at, SOLUTION_TAP_RADIUS, nextId);
      if (!res.ok) return { ok: false, error: `${step.type} rejected (${res.reason})` };
      return { ok: true, pieces: res.pieces, cuts: res.cuts, chords: res.sourceChords };
    }
    case 'glue': {
      const a = hitTestPieces(pieces, step.a);
      const b = hitTestPieces(pieces, step.b);
      if (!a || !b) return { ok: false, error: `no piece to glue at ${(a ? step.b : step.a).join(',')}` };
      const res = gluePieces(pieces, a.id, b.id, nextId);
      if (!res.ok) return { ok: false, error: `glue rejected (${res.reason})` };
      return { ok: true, pieces: res.pieces, cuts: 0, chords: [] };
    }
    case 'move': {
      const piece = findPieceByPlankPoint(pieces, step.pick);
      if (!piece) return { ok: false, error: `no piece at ${step.pick.join(',')}` };
      const transform = placeByAnchor(step.rotate ?? 0, step.anchor, step.to, step.flip);
      return { ok: true, pieces: pieces.map((p) => (p.id === piece.id ? { ...p, transform } : p)), cuts: 0, chords: [] };
    }
  }
}

function run(level: LevelDef, onStep: (res: StepResult, i: number) => void): Piece[] {
  let pieces = createInitialPieces(level);
  let n = pieces.length;
  level.solution.forEach((step, i) => {
    const res = applyStep(pieces, step, () => `p${n++}`);
    if (res.ok) pieces = res.pieces;
    onStep(res, i);
  });
  return pieces;
}

export function runSolution(level: LevelDef): SolutionRun {
  let cuts = 0;
  const errors: string[] = [];
  const pieces = run(level, (res, i) => {
    if (res.ok) cuts += res.cuts;
    else errors.push(`step ${i}: ${res.error}`);
  });
  return { pieces, cuts, report: validateLevel(level, pieces), errors };
}

/**
 * The actual cut lines of a level's intended solution (saw chords, jigsaw path segments, chisel
 * notch sides), in ORIGINAL PLANK coordinates, grouped per cutting step (a stroke that crosses
 * several pieces yields several chords). Uses the gameplay rules, so moved-then-cut pieces are
 * handled exactly.
 */
export function solutionCutChords(level: LevelDef): [Point, Point][][] {
  const groups: [Point, Point][][] = [];
  run(level, (res) => {
    if (res.ok && res.chords.length) groups.push(res.chords);
  });
  return groups;
}
