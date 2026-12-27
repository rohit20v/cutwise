/**
 * Pure reward logic: (meta state, completion) → (new state, rewards). No persistence.
 *
 * First clears (campaign levels not yet in `cleared`) and fresh generated levels (commission,
 * time attack, rush) pay full rewards. A campaign REPLAY pays a flat token amount and leaves the
 * streak untouched, so grinding an easy level earns nothing worth farming. Custom (editor)
 * levels pay nothing at all.
 */
import { MAX_CHIP_MULT } from '../boosters/ids';
import { ALL_INFO, bossChapter } from '../levels/levelIndex';
import { getLevel } from '../levels/levelRegistry';
import { CHAPTERS } from '../levels/levelTypes';
import { unlockAchievements } from './achievements';
import type { CompletionContext, Rewards } from './meta';
import { rankForXp } from './rank';
import { STAMP_CHIPS, STAMP_XP, stampFor, stampMet } from './stamps';
import type { MetaState } from './state';

export const REPLAY_CHIPS = 3;
/** Streak lengths that are celebrated (every multiple, once, when it is a new best). */
export const STREAK_MILESTONE = 7;
const REPLAY_XP = 5;
const KNOWN = new Set(ALL_INFO.map((l) => l.id));

/** Chips: round(score / 50) plus bonuses (first clear +5, 3★ +3, under par +4, zero waste +3, +1 per perfect cut up to 5). */
export function baseChips(ctx: CompletionContext, first: boolean): number {
  const { result } = ctx;
  return (
    Math.round(result.score / 50) +
    (first ? 5 : 0) +
    (result.stars === 3 ? 3 : 0) +
    (result.underPar ? 4 : 0) +
    (result.wastePct === 0 ? 3 : 0) +
    Math.min(5, ctx.perfectCuts) +
    Math.min(3, ctx.onBeat ?? 0)
  );
}

/** XP: round(score / 25), first clear +15, 3★ +10, under par +10. */
function baseXp(ctx: CompletionContext, first: boolean): number {
  return Math.round(ctx.result.score / 25) + (first ? 15 : 0) + (ctx.result.stars === 3 ? 10 : 0) + (ctx.result.underPar ? 10 : 0);
}

/** Extra chips for a streak of `streak` (after this clear): 0 below 2, then the streak length, capped at 10. */
export const streakBonus = (streak: number): number => (streak >= 2 ? Math.min(10, streak) : 0);

export function applyCompletion(meta: MetaState, ctx: CompletionContext, today: string): { meta: MetaState; rewards: Rewards } {
  const none: Rewards = { chips: 0, xp: 0, rankUp: null, streak: meta.streak, streakBonus: 0, chapter: null, streakMilestone: null, achievements: [], chipMult: 1, brokenStreak: 0 };
  if (ctx.mode === 'custom') return { meta, rewards: none };

  const campaign = ctx.mode === 'campaign';
  const first = campaign && !meta.cleared.includes(ctx.levelId);
  const fresh = !campaign || first;
  const { result } = ctx;

  let chips = REPLAY_CHIPS;
  let xp = REPLAY_XP;
  let streak = meta.streak;
  let bonus = 0;
  if (fresh) {
    streak = result.stars === 3 ? meta.streak + 1 : 0;
    bonus = result.stars === 3 ? streakBonus(streak) : 0;
    chips = baseChips(ctx, first) + bonus;
    xp = baseXp(ctx, first);
  }

  const track = first && KNOWN.has(ctx.levelId);
  const boss = track ? bossChapter(ctx.levelId) : undefined;
  const chapter = boss && !meta.chapters.includes(boss.id) ? boss : undefined;
  // Golden Saw (×2) and Happy Hour (×2) stack up to ×3 chips, never ×4. They multiply the level's own
  // chips only: the chapter bonus and the stamp reward are paid as listed.
  const chipMult = Math.min(MAX_CHIP_MULT, (ctx.golden ? 2 : 1) * (ctx.happyHour ? 2 : 1));
  chips *= chipMult;
  let flat = chapter?.bonus ?? 0;
  // Master Craftsman stamp: judged on every campaign completion, paid once per level.
  const stampLevel = campaign ? getLevel(ctx.levelId) : undefined;
  const stamp = stampLevel && stampFor(stampLevel);
  const stamped = !!stampLevel && meta.stamps.includes(ctx.levelId);
  const earnedStamp = !!stamp && !stamped && stampMet(stamp, { ...ctx, wastePct: result.wastePct });
  if (earnedStamp) {
    flat += STAMP_CHIPS;
    xp += STAMP_XP;
  }
  chips += flat;
  xp *= ctx.golden ? 2 : 1;
  const milestone = fresh && streak > meta.bestStreak && streak % STREAK_MILESTONE === 0 ? streak : null;
  let next: MetaState = {
    ...meta,
    chips: Math.min(1e9, meta.chips + chips),
    earned: Math.min(1e9, meta.earned + chips),
    xp: Math.min(1e9, meta.xp + xp),
    streak,
    bestStreak: Math.max(meta.bestStreak, streak),
    stats: {
      zeroWaste: meta.stats.zeroWaste + (fresh && result.wastePct === 0 ? 1 : 0),
      underPar: meta.stats.underPar + (fresh && result.underPar ? 1 : 0),
      commissions: meta.stats.commissions + (fresh && ctx.mode === 'commission' ? 1 : 0),
    },
    chapters: chapter ? [...meta.chapters, chapter.id] : meta.chapters,
    stamps: earnedStamp ? [...meta.stamps, ctx.levelId] : meta.stamps,
    cleared: track ? [...meta.cleared, ctx.levelId] : meta.cleared,
    unaided: track && ctx.hintsUsed === 0 ? [...meta.unaided, ctx.levelId] : meta.unaided,
  };
  const unlocked = unlockAchievements(next, ctx, today);
  next = unlocked.meta;

  const from = rankForXp(meta.xp);
  const to = rankForXp(next.xp);
  return {
    meta: next,
    rewards: { chips, xp, rankUp: to > from ? { from, to } : null, streak, streakBonus: bonus,
      chapter: chapter ? { id: chapter.id, title: chapter.title, number: CHAPTERS.indexOf(chapter) + 1, bonus: chapter.bonus } : null,
      streakMilestone: milestone,
      achievements: unlocked.unlocked,
      chipMult,
      flatChips: flat,
      stamp: stamp ? { goal: stamp.goal, status: earnedStamp ? 'earned' : stamped ? 'done' : 'open', chips: STAMP_CHIPS } : null,
      brokenStreak: fresh && streak === 0 && meta.streak >= 3 ? meta.streak : 0 },
  };
}
