/**
 * Executes a level's authored solution with the same rules as gameplay. Used by tests to
 * prove each campaign level is solvable at par.
 */
import type { AssemblyReport } from '../geometry/validation';
import type { LevelDef, SolutionStep } from '../levels/levelTypes';
import type { Point } from '../geometry/types';
import { angleDiff } from '../geometry/transforms';
import {
  advanceBelt,
  chiselCut,
  createInitialPieces,
  findPieceByPlankPoint,
  gluePieces,
  hitTestPieces,
  jigsawCut,
  latheCut,
  latheTurn,
  placeByAnchor,
  placed,
  sawCut,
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
function applyStep(level: LevelDef, pieces: Piece[], step: SolutionStep, nextId: () => string): StepResult {
  const same = (next: Piece[]): StepResult => ({ ok: true, pieces: next, cuts: 0, chords: [] });
  switch (step.type) {
    case 'cut':
    case 'jigsaw':
    case 'chisel':
    case 'lathe-cut': {
      if (step.type === 'lathe-cut' && !level.lathe) return { ok: false, error: 'lathe-cut on a level without a lathe' };
      const res =
        step.type === 'cut'
          ? sawCut(level, pieces, step.from, step.to, nextId)
          : step.type === 'jigsaw'
            ? jigsawCut(level, pieces, step.path, nextId)
            : step.type === 'chisel'
              ? chiselCut(level, pieces, step.at, SOLUTION_TAP_RADIUS, nextId)
              : latheCut(pieces, level.lathe!, nextId);
      if (!res.ok) return { ok: false, error: `${step.type} rejected (${res.reason})` };
      return { ok: true, pieces: res.pieces, cuts: res.cuts, chords: res.sourceChords };
    }
    case 'glue': {
      const a = hitTestPieces(pieces, step.a);
      const b = hitTestPieces(pieces, step.b);
      if (!a || !b) return { ok: false, error: `no piece to glue at ${(a ? step.b : step.a).join(',')}` };
      const res = gluePieces(pieces, a.id, b.id, nextId);
      if (!res.ok) return { ok: false, error: `glue rejected (${res.reason})` };
      return same(res.pieces);
    }
    case 'turn': {
      const next = level.lathe && latheTurn(pieces, level.lathe, step.times);
      return next ? same(next) : { ok: false, error: 'nothing on the lathe to turn' };
    }
    case 'wait':
      return level.conveyor ? same(advanceBelt(pieces, level.conveyor, step.seconds)) : { ok: false, error: 'wait on a level without a conveyor' };
    case 'move': {
      const piece = findPieceByPlankPoint(pieces, step.pick);
      if (!piece) return { ok: false, error: `no piece at ${step.pick.join(',')}` };
      if (level.warp && Math.abs(angleDiff(step.rotate ?? 0, piece.transform.rot)) > 1e-6) {
        return { ok: false, error: `move turns a warped piece by hand (it is at ${piece.transform.rot}°)` };
      }
      const transform = placeByAnchor(step.rotate ?? 0, step.anchor, step.to, step.flip);
      return same(pieces.map((p) => (p.id === piece.id ? placed(p, transform) : p)));
    }
  }
}

function run(level: LevelDef, onStep: (res: StepResult, step: SolutionStep, i: number) => void): Piece[] {
  let pieces = createInitialPieces(level);
  let n = pieces.length;
  level.solution.forEach((step, i) => {
    const res = applyStep(level, pieces, step, () => `p${n++}`);
    if (res.ok) pieces = res.pieces;
    onStep(res, step, i);
  });
  return pieces;
}

export function runSolution(level: LevelDef): SolutionRun {
  let cuts = 0;
  const errors: string[] = [];
  const pieces = run(level, (res, _step, i) => {
    if (res.ok) cuts += res.cuts;
    else errors.push(`step ${i}: ${res.error}`);
  });
  return { pieces, cuts, report: validateLevel(level, pieces), errors };
}

/**
 * The actual cut lines of a level's intended solution, in ORIGINAL PLANK coordinates, one entry per
 * effective cutting step (saw chords, jigsaw path segments, chisel notch sides, lathe cuts; mirrored
 * strokes included). Uses the gameplay rules, so moved, turned, sprung or belt-carried pieces are exact.
 */
export function solutionCuts(level: LevelDef): { type: SolutionStep['type']; chords: [Point, Point][] }[] {
  const out: { type: SolutionStep['type']; chords: [Point, Point][] }[] = [];
  run(level, (res, step) => {
    if (res.ok && res.chords.length) out.push({ type: step.type, chords: res.chords });
  });
  return out;
}

/** `solutionCuts` chords grouped per cutting step (a stroke that crosses several pieces yields several chords). */
export function solutionCutChords(level: LevelDef): [Point, Point][][] {
  return solutionCuts(level).map((c) => c.chords);
}
