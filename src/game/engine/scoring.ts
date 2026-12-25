/**
 * Scoring model (explicit and deterministic).
 *
 *   A geometrically incorrect assembly scores nothing — validation is a hard gate.
 *
 *   score = 500                                   (correct geometry)
 *         + 300 × min(1, parCuts / cuts)           (cut economy; full marks at or under par)
 *         + 200 × usedArea / plankArea             (material efficiency)
 *
 *   waste      = plankArea − usedArea   (offcuts left on the bench)
 *   efficiency = usedArea / plankArea
 *
 *   Stars: ★ solved · ★★ within par + 1 cut · ★★★ at or under par.
 *
 * Note: in a valid solution `usedArea` equals the target area (within tolerance), so waste is
 * bounded below by the level design. Zero-waste levels are marked as such in the UI.
 */
import type { AssemblyReport } from '../geometry/validation';

export interface LevelResult {
  cuts: number;
  parCuts: number;
  plankArea: number;
  usedArea: number;
  wasteArea: number;
  /** 0..1 */
  wastePct: number;
  /** 0..1 */
  efficiency: number;
  stars: 1 | 2 | 3;
  score: number;
}

export function scoreLevel(report: AssemblyReport, cuts: number, parCuts: number, plankArea: number): LevelResult | null {
  if (!report.solved) return null;
  const usedArea = Math.min(report.usedArea, plankArea);
  const wasteArea = Math.max(0, plankArea - usedArea);
  const efficiency = plankArea > 0 ? usedArea / plankArea : 0;
  const cutEconomy = cuts <= parCuts ? 1 : parCuts / Math.max(1, cuts);
  const score = Math.round(500 + 300 * cutEconomy + 200 * efficiency);
  const stars: 1 | 2 | 3 = cuts <= parCuts ? 3 : cuts <= parCuts + 1 ? 2 : 1;
  return {
    cuts,
    parCuts,
    plankArea,
    usedArea,
    wasteArea: wasteArea < 1e-6 ? 0 : wasteArea,
    wastePct: wasteArea < 1e-6 ? 0 : wasteArea / plankArea,
    efficiency,
    stars,
    score,
  };
}
