import type { LevelResult } from '../../game/engine/scoring';

/** Why a solve was a close call: no waste at all, the clock nearly out, or a boss plank at exactly par. */
export function closeCalls(r: LevelResult, boss: boolean, secondsLeft?: number): string[] {
  const out: string[] = [];
  if (r.wasteArea === 0) out.push('0% waste');
  if (secondsLeft !== undefined && secondsLeft > 0 && secondsLeft <= 3) out.push(`${secondsLeft < 1 ? '<1' : Math.ceil(secondsLeft)} s left`);
  if (boss && r.cuts === r.parCuts) out.push('Boss at par');
  return out;
}
