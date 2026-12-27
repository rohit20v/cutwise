/** Limited undos: each attempt (a level start or a Restart) allows UNDOS_PER_ATTEMPT; more cost an ad or chips. */
import { progress } from '../progression/ProgressManager';

export const UNDOS_PER_ATTEMPT = 2;
/** Wood chips for one extra undo when no rewarded ad can be shown. */
export const UNDO_CHIP_COST = 15;

/** Pay chips for one extra undo; false when short of chips. */
export function payChipsUndo(): boolean {
  const m = progress.meta;
  if (m.chips < UNDO_CHIP_COST) return false;
  progress.setMeta({ ...m, chips: m.chips - UNDO_CHIP_COST });
  return true;
}
