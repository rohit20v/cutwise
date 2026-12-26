import { TOOL_INFO } from '../engine/tools';
import { CHAPTERS, WORKSHOP_TRACK, type Chapter, type LevelDef } from './levelTypes';
import { basicsLevels } from './levels/basics';
import { geometryLevels } from './levels/geometry';
import { efficiencyLevels } from './levels/efficiency';
import { advancedLevels } from './levels/advanced';
import { craftsmanLevels } from './levels/craftsman';
import { breatherLevels } from './levels/breather';
import { masterLevels } from './levels/master';
import { logLevels } from './levels/logs';
import { workshopLevels } from './levels/workshop';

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

/** Round-log side track, in order. */
export const LOG_LEVELS: readonly LevelDef[] = logLevels;

/** Workshop-rules side track (special tools and wood rules), in order. */
export const WORKSHOP_LEVELS: readonly LevelDef[] = workshopLevels;

/** Every level in the game (main campaign first). */
export const ALL_LEVELS: readonly LevelDef[] = [...LEVELS, ...LOG_LEVELS, ...WORKSHOP_LEVELS];

export function getLevel(id: string): LevelDef | undefined {
  return ALL_LEVELS.find((l) => l.id === id);
}

export function isLogLevel(id: string): boolean {
  return LOG_LEVELS.some((l) => l.id === id);
}

/** Workshop rank a level needs: the track's rank, or more for the tools it uses. */
export function requiredRank(level: LevelDef): number {
  if (!WORKSHOP_LEVELS.includes(level)) return 1;
  return Math.max(WORKSHOP_TRACK.rank, ...(level.tools ?? []).map((t) => TOOL_INFO[t].rank));
}

/**
 * Workshop-track unlocking: in order, once the player's workshop rank covers the level.
 * Returns undefined for levels outside the track.
 */
export function workshopUnlocked(id: string, rank: number, completed: (id: string) => boolean): boolean | undefined {
  const k = WORKSHOP_LEVELS.findIndex((l) => l.id === id);
  if (k < 0) return undefined;
  if (completed(id)) return true;
  return rank >= requiredRank(WORKSHOP_LEVELS[k]) && (k === 0 || completed(WORKSHOP_LEVELS[k - 1].id));
}

/** Display number: "12" for campaign levels, "L3" for round logs, "W2" for workshop levels (unpadded). */
export function levelLabel(id: string): string {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i >= 0) return String(i + 1);
  const j = LOG_LEVELS.findIndex((l) => l.id === id);
  if (j >= 0) return `L${j + 1}`;
  const k = WORKSHOP_LEVELS.findIndex((l) => l.id === id);
  return k >= 0 ? `W${k + 1}` : '?';
}

export function levelIndex(id: string): number {
  return LEVELS.findIndex((l) => l.id === id);
}

/** Next level in the same track. */
export function nextLevel(id: string): LevelDef | undefined {
  const i = levelIndex(id);
  if (i >= 0) return LEVELS[i + 1];
  for (const track of [LOG_LEVELS, WORKSHOP_LEVELS]) {
    const j = track.findIndex((l) => l.id === id);
    if (j >= 0) return track[j + 1];
  }
  return undefined;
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
