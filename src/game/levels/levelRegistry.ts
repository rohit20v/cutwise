import type { LevelCategory, LevelDef } from './levelTypes';
import { basicsLevels } from './levels/basics';
import { geometryLevels } from './levels/geometry';
import { efficiencyLevels } from './levels/efficiency';
import { advancedLevels } from './levels/advanced';

/** Campaign order. Levels unlock sequentially. */
export const LEVELS: readonly LevelDef[] = [...basicsLevels, ...geometryLevels, ...efficiencyLevels, ...advancedLevels];

export const CATEGORY_ORDER: readonly LevelCategory[] = ['basics', 'geometry', 'efficiency', 'advanced'];

export function getLevel(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function levelIndex(id: string): number {
  return LEVELS.findIndex((l) => l.id === id);
}

export function nextLevel(id: string): LevelDef | undefined {
  const i = levelIndex(id);
  return i >= 0 ? LEVELS[i + 1] : undefined;
}
