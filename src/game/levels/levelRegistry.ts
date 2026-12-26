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
import { chapter5Levels } from './levels/chapter5';
import { chapter6Levels } from './levels/chapter6';
import { chapter7Levels } from './levels/chapter7';
import { chapter8Levels } from './levels/chapter8';
import { chapter9Levels } from './levels/chapter9';
import { chapter10Levels } from './levels/chapter10';
import { chapter11Levels } from './levels/chapter11';
import { chapter12Levels } from './levels/chapter12';
import { chapter13Levels } from './levels/chapter13';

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
 *   1–20 rising · 21–25 breather · 26–40 rising to the finale · 41–43 tool intro (easier) · 44–60 rising
 *   61+: one new idea per chapter — each opens easier and climbs to its boss
 */
export const LEVELS: readonly LevelDef[] = [
  ...OPENING,
  ...craftsmanLevels.slice(0, 2), // 19–20: first peak
  ...breatherLevels, // 21–25
  ...craftsmanLevels.slice(2), // 26–32
  ...masterLevels, // 33–40
  ...chapter5Levels, // 41–50: the tools
  ...chapter6Levels, // 51–60: wood rules
  ...chapter7Levels, // 61–70
  ...chapter8Levels, // 71–80
  ...chapter9Levels, // 81–90
  ...chapter10Levels, // 91–100
  ...chapter11Levels, // 101–110
  ...chapter12Levels, // 111–120
  ...chapter13Levels, // 121–130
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

/** The chapter whose boss plank this level is, if any. */
export function bossChapter(levelId: string): Chapter | undefined {
  return CHAPTERS.find((c) => c.boss === levelId);
}

/** Chapters with their levels, in campaign order. */
export function chapters(): { chapter: Chapter; levels: LevelDef[] }[] {
  return CHAPTERS.map((chapter) => ({ chapter, levels: LEVELS.slice(chapter.from - 1, chapter.to) }));
}
