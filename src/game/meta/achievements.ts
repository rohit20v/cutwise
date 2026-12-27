/** Achievements as data: a pure predicate over the latest completion (if any) and meta state. */
import { CHAPTERS } from '../levels/levelTypes';
import { CAMPAIGN_INFO, LOG_INFO } from '../levels/levelIndex';
import { SHOP_SPECIES } from './catalog';
import { rankForXp } from './rank';
import type { Achievement, CompletionContext } from './meta';
import type { MetaState } from './state';

export interface AchievementDef extends Achievement {
  /** `ctx` is null when checked outside a completion (e.g. after a purchase). */
  test: (meta: MetaState, ctx: CompletionContext | null) => boolean;
}

/** True when every id is in the set. An empty list never counts (a chapter with no levels can't be cleared). */
export const hasAll = (meta: Pick<MetaState, 'cleared' | 'unaided'>, ids: readonly string[], set: 'cleared' | 'unaided' = 'cleared') =>
  ids.length > 0 && ids.every((id) => meta[set].includes(id));
const has = hasAll;
const chapterIds = (from: number, to: number) => CAMPAIGN_INFO.slice(from - 1, to).map((l) => l.id);
const owned = (meta: MetaState) => SHOP_SPECIES.filter((id) => meta.owned.includes(id)).length;

const chapterAchievements: AchievementDef[] = CHAPTERS.map((c) => ({
  id: `chapter-${c.id}`,
  title: `${c.title} complete`,
  description: `Clear every level in the ${c.title} chapter.`,
  test: (m) => has(m, chapterIds(c.from, c.to)),
}));

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first-cut', title: 'First cut', description: 'Complete your first level.', test: (m) => m.cleared.length >= 1 },
  { id: 'first-under-par', title: 'Under par', description: 'Solve a level in fewer cuts than par.', test: (m) => m.stats.underPar >= 1 },
  { id: 'under-par-10', title: 'Thrifty hands', description: 'Solve 10 levels in fewer cuts than par.', test: (m) => m.stats.underPar >= 10 },
  { id: 'zero-waste-10', title: 'Waste not', description: 'Finish 10 levels with zero waste.', test: (m) => m.stats.zeroWaste >= 10 },
  { id: 'dead-straight', title: 'Dead straight', description: 'Land 5 perfect cuts in one level.', test: (_m, c) => !!c && c.perfectCuts >= 5 },
  { id: 'combo-10', title: 'In the groove', description: 'Reach a 10 combo.', test: (_m, c) => !!c && c.maxCombo >= 10 },
  { id: 'swift', title: 'Swift', description: 'Earn 3 stars in under 30 seconds.', test: (_m, c) => !!c && c.result.stars === 3 && c.seconds < 30 },
  ...chapterAchievements,
  {
    id: 'unaided',
    title: 'Unaided',
    description: 'Clear a whole chapter without using a hint.',
    test: (m) => CHAPTERS.some((c) => has(m, chapterIds(c.from, c.to), 'unaided')),
  },
  { id: 'round-logs', title: 'Heart of the log', description: 'Clear every Round Logs level.', test: (m) => has(m, LOG_INFO.map((l) => l.id)) },
  { id: 'clears-25', title: 'Regular', description: 'Clear 25 different levels.', test: (m) => m.cleared.length >= 25 },
  { id: 'streak-5', title: 'Steady hand', description: 'Earn 3 stars on 5 levels in a row.', test: (m) => m.bestStreak >= 5 },
  { id: 'streak-10', title: 'On a roll', description: 'Earn 3 stars on 10 levels in a row.', test: (m) => m.bestStreak >= 10 },
  { id: 'rank-5', title: 'Carver’s rank', description: 'Reach workshop rank 5.', test: (m) => rankForXp(m.xp) >= 5 },
  { id: 'rank-10', title: 'Craftsman’s rank', description: 'Reach workshop rank 10.', test: (m) => rankForXp(m.xp) >= 10 },
  { id: 'collector-3', title: 'Collector', description: 'Own 3 wood species from the shop.', test: (m) => owned(m) >= 3 },
  { id: 'collector-all', title: 'Lumber yard', description: 'Own every wood species in the shop.', test: (m) => owned(m) >= SHOP_SPECIES.length },
  { id: 'commission-10', title: 'Commission master', description: 'Complete 10 commissions.', test: (m) => m.stats.commissions >= 10 },
  { id: 'hoard-500', title: 'Chip hoard', description: 'Earn 500 wood chips in total.', test: (m) => m.earned >= 500 },
];

/** Unlock every achievement whose predicate now holds. Returns the new state and what unlocked. */
export function unlockAchievements(meta: MetaState, ctx: CompletionContext | null, today: string): { meta: MetaState; unlocked: Achievement[] } {
  const unlocked = ACHIEVEMENTS.filter((a) => !(a.id in meta.achievements) && a.test(meta, ctx));
  if (!unlocked.length) return { meta, unlocked: [] };
  const achievements = { ...meta.achievements };
  for (const a of unlocked) achievements[a.id] = today;
  return { meta: { ...meta, achievements }, unlocked: unlocked.map(({ id, title, description }) => ({ id, title, description })) };
}
