import type { LevelResult } from '../../game/engine/scoring';

export interface CloseCall {
  /** Short reason, e.g. "2 s left" (the moment's title reads "Close call · <label>"). */
  label: string;
  /** One line about this reason, shown when it is the only one. */
  detail: string;
}

/**
 * Why a solve was a close call: the clock nearly out, or a boss plank at exactly par. (Zero waste is not
 * a trigger: a correct solve always wastes exactly the level's spare wood, so it's either guaranteed or
 * impossible.)
 */
export function closeCalls(r: LevelResult, boss: boolean, secondsLeft?: number): CloseCall[] {
  const out: CloseCall[] = [];
  if (secondsLeft !== undefined && secondsLeft > 0 && secondsLeft <= 3) out.push({ label: `${secondsLeft < 1 ? '<1' : Math.ceil(secondsLeft)} s left`, detail: 'Beat the clock by a whisker' });
  if (boss && r.cuts === r.parCuts) out.push({ label: 'Boss at par', detail: 'Not a cut to spare' });
  return out;
}
