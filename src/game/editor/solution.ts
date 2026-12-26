/**
 * Turns what the author did in a playtest (the engine's action log) into a level solution,
 * then proves it with the real rules (`runSolution`). Only a level whose recorded solution
 * solves at par counts as verified.
 */
import { runSolution } from '../engine/solutionRunner';
import type { ReplayAction } from '../engine/GameState';
import { createInitialPieces, cutPieces, type Piece } from '../engine/rules';
import { centroid, pointStrictlyInside, roundPoint } from '../geometry/polygon';
import { applyTransform } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { LevelDef, SolutionStep } from '../levels/levelTypes';

/** A point strictly inside the polygon: the centroid when it fits, else the middle of the widest scanline span. */
export function interiorPoint(poly: Polygon): Point {
  const c = centroid(poly);
  if (pointStrictlyInside(c, poly)) return c;
  const ys = poly.map((p) => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  let best: Point | null = null;
  let bestW = 0;
  for (const f of [0.5, 0.25, 0.75, 0.4, 0.6, 0.15, 0.85, 0.33, 0.67]) {
    const y = lo + (hi - lo) * f;
    const xs: number[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const w = xs[k + 1] - xs[k];
      const p: Point = [(xs[k] + xs[k + 1]) / 2, y];
      if (w > bestW && pointStrictlyInside(p, poly)) {
        bestW = w;
        best = p;
      }
    }
  }
  return best ?? c;
}

const r6 = (p: Point): Point => roundPoint(p, 1e-6);

/** Null when the log cannot be replayed (a cut the rules reject, or a move of an unknown piece). */
export function logToSolution(level: LevelDef, log: readonly ReplayAction[]): SolutionStep[] | null {
  let pieces: Piece[] = createInitialPieces(level);
  let n = 1; // the engine numbers new pieces p1, p2… in the same order
  const steps: SolutionStep[] = [];
  let lastMove = null as { id: string; index: number } | null;
  for (const act of log) {
    if (act.type === 'cut') {
      let from = act.a;
      let to = act.b;
      const mark = n;
      let res = cutPieces(pieces, from, to, () => `p${n++}`);
      if (!res.ok && act.extension) {
        // The author's stroke stopped short of the edge: stretch it to where the rules accepted it.
        n = mark;
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
        const ux = ((to[0] - from[0]) / len) * act.extension;
        const uy = ((to[1] - from[1]) / len) * act.extension;
        from = [from[0] - ux, from[1] - uy];
        to = [to[0] + ux, to[1] + uy];
        res = cutPieces(pieces, from, to, () => `p${n++}`);
      }
      if (!res.ok) return null;
      pieces = res.pieces;
      steps.push({ type: 'cut', from: r6(from), to: r6(to) });
      lastMove = null;
    } else if (act.type === 'place') {
      const piece = pieces.find((p) => p.id === act.pieceId);
      if (!piece) return null;
      const pick = r6(interiorPoint(piece.shape));
      const step: SolutionStep = { type: 'move', pick, rotate: act.transform.rot, anchor: pick, to: r6(applyTransform(act.transform, pick)) };
      pieces = pieces.map((p) => (p.id === piece.id ? { ...p, transform: act.transform } : p));
      if (lastMove?.id === piece.id) steps[lastMove.index] = step;
      else {
        lastMove = { id: piece.id, index: steps.length };
        steps.push(step);
      }
    } else return null; // jigsaw/chisel etc. are not editor solutions
  }
  return steps;
}

export type Verification = { ok: true; solution: SolutionStep[]; parCuts: number } | { ok: false; reason: string };

/** Converts a solved playtest and checks it: the recorded solution must solve the level at par. */
export function verifyPlaytest(level: LevelDef, log: readonly ReplayAction[]): Verification {
  const solution = logToSolution(level, log);
  if (!solution) return { ok: false, reason: 'The recorded moves could not be replayed.' };
  const parCuts = solution.filter((s) => s.type === 'cut').length ? runSolution({ ...level, solution }).cuts : 0;
  if (parCuts < 1) return { ok: false, reason: 'A level needs at least one cut.' };
  const run = runSolution({ ...level, solution, parCuts });
  if (run.errors.length || !run.report.solved || run.cuts !== parCuts) return { ok: false, reason: 'The recorded solution did not solve the level on replay.' };
  return { ok: true, solution, parCuts };
}
