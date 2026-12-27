import type { LevelResult } from '../../src/game/engine/scoring';
import type { CompletionContext } from '../../src/game/meta/meta';

export function ctx(over: Partial<Omit<CompletionContext, 'result'>> & { result?: Partial<LevelResult> } = {}): CompletionContext {
  const { result, ...rest } = over;
  return {
    levelId: 'nonexistent',
    mode: 'campaign',
    hintsUsed: 0,
    perfectCuts: 0,
    maxCombo: 0,
    seconds: 60,
    // One of each, so a campaign clear does not also earn the level's Master Craftsman stamp unless a test asks for it.
    rotations: 1,
    undos: 1,
    ...rest,
    result: { cuts: 2, parCuts: 2, plankArea: 10, usedArea: 8, wasteArea: 2, wastePct: 0.2, efficiency: 0.8, stars: 3, underPar: false, score: 1000, ...result },
  };
}
