import { CHAPTERS, type Chapter, type LevelDef } from './levelTypes';
import { basicsLevels } from './levels/basics';
import { geometryLevels } from './levels/geometry';
import { efficiencyLevels } from './levels/efficiency';
import { advancedLevels } from './levels/advanced';
import { craftsmanLevels } from './levels/craftsman';
import { breatherLevels } from './levels/breather';
import { masterLevels } from './levels/master';

const byId = new Map<string, LevelDef>(
  [...basicsLevels, ...geometryLevels, ...efficiencyLevels, ...advancedLevels].map((l) => [l.id, l]),
);

/** Original 18 levels, ordered by difficulty (campaign slots 1–18). */
const OPENING = [
  'first-cut', 'stack', 'turn', 'slant', 'three-strips', 'triangle', 'long-way-round', 'lean-to', 'cross', 'house',
  'trapezoid', 'offcut', 'staircase', 'diamond', 'fold', 'hexagon', 'chevron', 'sawtooth',
].map((id) => byId.get(id)!);

/**
 * Campaign order. Levels unlock sequentially.
 *   1–20  rising   · 21–25 breather · 26+ rising to the hardest
 */
export const LEVELS: readonly LevelDef[] = [
  ...OPENING,
  ...craftsmanLevels.slice(0, 2), // 19–20: first peak
  ...breatherLevels, // 21–25
  ...craftsmanLevels.slice(2), // 26–32
  ...masterLevels, // 33+
];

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

export function chapterOf(index0: number): Chapter {
  const n = index0 + 1;
  return CHAPTERS.find((c) => n >= c.from && n <= c.to) ?? CHAPTERS[CHAPTERS.length - 1];
}

/** Chapters that actually contain levels, with their levels. */
export function chapters(): { chapter: Chapter; levels: LevelDef[] }[] {
  return CHAPTERS.map((chapter) => ({
    chapter,
    levels: LEVELS.filter((_, i) => chapterOf(i).id === chapter.id),
  })).filter((c) => c.levels.length > 0);
}
