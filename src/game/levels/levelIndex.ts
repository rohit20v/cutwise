/**
 * Synchronous level index: ids, names, order, tracks, chapters and unlock maths, with no geometry.
 * The full level data (targets, planks, solutions, stories) is behind `loadLevels()`.
 * The index itself is generated; tests fail when it drifts from the full registry.
 */
import { CHAPTERS, type Chapter, type LevelInfo } from './levelTypes';
import { CAMPAIGN_INFO, LOG_INFO, WORKSHOP_INFO } from './levelIndex.gen';

export { CAMPAIGN_INFO, LOG_INFO, WORKSHOP_INFO };

/** Every level in the game (main campaign first). */
export const ALL_INFO: readonly LevelInfo[] = [...CAMPAIGN_INFO, ...LOG_INFO, ...WORKSHOP_INFO];

const byId = new Map<string, LevelInfo>(ALL_INFO.map((l) => [l.id, l]));

export type Track = 'campaign' | 'logs' | 'workshop';

export const levelInfo = (id: string): LevelInfo | undefined => byId.get(id);

export function trackOf(id: string): Track {
  return WORKSHOP_INFO.some((l) => l.id === id) ? 'workshop' : LOG_INFO.some((l) => l.id === id) ? 'logs' : 'campaign';
}

/**
 * Workshop-track unlocking: in order, once the player's workshop rank covers the level.
 * Returns undefined for levels outside the track.
 */
export function workshopUnlocked(id: string, rank: number, completed: (id: string) => boolean): boolean | undefined {
  const k = WORKSHOP_INFO.findIndex((l) => l.id === id);
  if (k < 0) return undefined;
  if (completed(id)) return true;
  return rank >= WORKSHOP_INFO[k].rank && (k === 0 || completed(WORKSHOP_INFO[k - 1].id));
}

/** Display number: "12" for campaign levels, "L3" for round logs, "W2" for workshop levels (unpadded). */
export function levelLabel(id: string): string {
  const i = levelIndex(id);
  if (i >= 0) return String(i + 1);
  const j = LOG_INFO.findIndex((l) => l.id === id);
  if (j >= 0) return `L${j + 1}`;
  const k = WORKSHOP_INFO.findIndex((l) => l.id === id);
  return k >= 0 ? `W${k + 1}` : '?';
}

/** 0-based campaign position, or -1 outside the campaign. */
export function levelIndex(id: string): number {
  return CAMPAIGN_INFO.findIndex((l) => l.id === id);
}

/** Next level in the same track. */
export function nextLevelInfo(id: string): LevelInfo | undefined {
  const i = levelIndex(id);
  if (i >= 0) return CAMPAIGN_INFO[i + 1];
  for (const track of [LOG_INFO, WORKSHOP_INFO]) {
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
export function chapters(): { chapter: Chapter; levels: LevelInfo[] }[] {
  return CHAPTERS.map((chapter) => ({ chapter, levels: CAMPAIGN_INFO.slice(chapter.from - 1, chapter.to) }));
}
