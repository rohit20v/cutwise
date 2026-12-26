import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { applyCompletion, baseChips, REPLAY_CHIPS, streakBonus } from '../../src/game/meta/rewards';
import { emptyMeta } from '../../src/game/meta/state';
import { ctx } from './helpers';

const D = '2026-01-02';
const id = LEVELS[0].id;

describe('rewards', () => {
  it('first clear: score/50 plus bonuses', () => {
    const c = ctx({ levelId: id, perfectCuts: 7, result: { score: 1150, underPar: true, wastePct: 0 } });
    // 23 + first 5 + 3★ 3 + under par 4 + zero waste 3 + perfect cuts capped at 5
    expect(baseChips(c, true)).toBe(43);
    const { rewards, meta } = applyCompletion(emptyMeta(), c, D);
    expect(rewards.chips).toBe(43);
    expect(meta.chips).toBe(43);
    expect(meta.cleared).toEqual([id]);
  });

  it('replays pay a flat token amount and never touch the streak', () => {
    const first = applyCompletion(emptyMeta(), ctx({ levelId: id }), D).meta;
    const again = applyCompletion(first, ctx({ levelId: id, result: { stars: 1 } }), D);
    expect(again.rewards.chips).toBe(REPLAY_CHIPS);
    expect(again.meta.streak).toBe(1);
    expect(again.meta.cleared).toEqual([id]);
  });

  it('streak grows on 3★ first clears, resets below 3★, bonus grows and caps', () => {
    let m = emptyMeta();
    const bonuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = applyCompletion(m, ctx({ levelId: LEVELS[i].id }), D);
      m = r.meta;
      bonuses.push(r.rewards.streakBonus);
    }
    expect(bonuses).toEqual([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10]);
    expect(m.bestStreak).toBe(12);
    const lost = applyCompletion(m, ctx({ levelId: LEVELS[12].id, result: { stars: 2 } }), D);
    expect(lost.rewards.streak).toBe(0);
    expect(lost.meta.bestStreak).toBe(12);
    expect(streakBonus(1)).toBe(0);
  });

  it('custom levels earn nothing', () => {
    const { rewards, meta } = applyCompletion(emptyMeta(), ctx({ mode: 'custom' }), D);
    expect(rewards).toMatchObject({ chips: 0, xp: 0, achievements: [] });
    expect(meta.chips).toBe(0);
  });

  it('generated modes pay full rewards every time', () => {
    const a = applyCompletion(emptyMeta(), ctx({ mode: 'commission', levelId: 'c-1' }), D);
    const b = applyCompletion(a.meta, ctx({ mode: 'commission', levelId: 'c-1' }), D);
    expect(a.rewards.chips).toBeGreaterThan(REPLAY_CHIPS);
    expect(b.rewards.chips).toBeGreaterThan(REPLAY_CHIPS);
    expect(b.meta.stats.commissions).toBe(2);
    expect(b.meta.cleared).toEqual([]);
  });

  it('reports rank-ups', () => {
    const r = applyCompletion({ ...emptyMeta(), xp: 40 }, ctx({ levelId: id }), D);
    expect(r.rewards.rankUp).toEqual({ from: 1, to: 2 });
  });

  it('unlocks achievements once, with the date', () => {
    const r = applyCompletion(emptyMeta(), ctx({ levelId: id, maxCombo: 10, perfectCuts: 5, seconds: 12 }), D);
    expect(r.rewards.achievements.map((a) => a.id).sort()).toEqual(['combo-10', 'dead-straight', 'first-cut', 'swift']);
    expect(r.meta.achievements['first-cut']).toBe(D);
    const r2 = applyCompletion(r.meta, ctx({ levelId: LEVELS[1].id, maxCombo: 12 }), '2026-02-02');
    expect(r2.rewards.achievements).toEqual([]);
    expect(r2.meta.achievements['first-cut']).toBe(D);
  });

  it('chapter and unaided achievements', () => {
    let m = emptyMeta();
    let last: string[] = [];
    for (const l of LEVELS.slice(0, 10)) {
      const r = applyCompletion(m, ctx({ levelId: l.id }), D);
      m = r.meta;
      last = r.rewards.achievements.map((a) => a.id);
    }
    expect(last).toContain('chapter-apprentice');
    expect(last).toContain('unaided');
    expect(m.unaided).toHaveLength(10);
  });
});
