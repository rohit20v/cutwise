import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/game/levels/levelTypes';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { applyCompletion, baseChips, REPLAY_CHIPS, streakBonus } from '../../src/game/meta/rewards';
import { emptyMeta, sanitizeMeta } from '../../src/game/meta/state';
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

  describe('chapter bonus', () => {
    const boss = CHAPTERS[0].boss;
    const cleared = LEVELS.slice(0, 9).map((l) => l.id);

    it('pays once, on the first clear of the boss, and records it', () => {
      const base = emptyMeta(cleared);
      const plain = applyCompletion(base, ctx({ levelId: LEVELS[0].id }), D).rewards.chips; // a replay, for scale
      expect(plain).toBe(REPLAY_CHIPS);
      // A hint keeps the boss's own stamp (No hints) out of the arithmetic.
      const c = ctx({ levelId: boss, hintsUsed: 1 });
      const first = applyCompletion(base, c, D);
      expect(first.rewards.chapter).toEqual({ id: 'apprentice', title: CHAPTERS[0].title, number: 1, bonus: CHAPTERS[0].bonus });
      expect(first.rewards.chips).toBe(baseChips(c, true) + streakBonus(1) + CHAPTERS[0].bonus);
      expect(first.meta.chapters).toEqual(['apprentice']);
      const again = applyCompletion(first.meta, c, D);
      expect(again.rewards.chapter).toBeNull();
      expect(again.rewards.chips).toBe(REPLAY_CHIPS);
      expect(again.meta.chapters).toEqual(['apprentice']);
    });

    it('does not pay again when the chapter was recorded but the clear was lost, nor for non-boss levels', () => {
      const m = { ...emptyMeta(cleared), chapters: ['apprentice'] };
      expect(applyCompletion(m, ctx({ levelId: boss }), D).rewards.chapter).toBeNull();
      expect(applyCompletion(emptyMeta(), ctx({ levelId: LEVELS[0].id }), D).rewards.chapter).toBeNull();
    });

    it('existing players who already cleared the boss get no windfall', () => {
      const old = emptyMeta([...cleared, boss]);
      expect(applyCompletion(old, ctx({ levelId: boss }), D).rewards.chapter).toBeNull();
    });

    it('is not paid by other modes or custom levels', () => {
      expect(applyCompletion(emptyMeta(cleared), ctx({ levelId: boss, mode: 'commission' }), D).rewards.chapter).toBeNull();
      expect(applyCompletion(emptyMeta(cleared), ctx({ levelId: boss, mode: 'custom' }), D).rewards.chapter).toBeNull();
    });

    it('sanitises saved chapters (known ids only, deduplicated)', () => {
      const raw = { ...emptyMeta(), chapters: ['master', 'master', 'nope', 7] };
      expect(sanitizeMeta(raw, []).chapters).toEqual(['master']);
      expect(sanitizeMeta({ ...emptyMeta(), chapters: undefined }, []).chapters).toEqual([]);
    });
  });

  describe('streak milestone', () => {
    const run = (n: number) => {
      let m = emptyMeta();
      const hits: (number | null)[] = [];
      for (let i = 0; i < n; i++) {
        const r = applyCompletion(m, ctx({ levelId: LEVELS[i].id }), D);
        m = r.meta;
        hits.push(r.rewards.streakMilestone);
      }
      return { m, hits };
    };

    it('fires at 7 and 14 in a row, nowhere else', () => {
      const { hits } = run(15);
      expect(hits.map((h, i) => (h ? i + 1 : 0)).filter(Boolean)).toEqual([7, 14]);
      expect(hits[6]).toBe(7);
    });

    it('fires once per length: re-reaching 7 after a reset is not a new best', () => {
      const { m } = run(8);
      const lost = applyCompletion(m, ctx({ levelId: LEVELS[8].id, result: { stars: 2 } }), D).meta;
      expect(lost.streak).toBe(0);
      let cur = lost;
      let fired = 0;
      for (let i = 9; i < 16; i++) {
        const r = applyCompletion(cur, ctx({ levelId: LEVELS[i].id }), D);
        cur = r.meta;
        if (r.rewards.streakMilestone) fired++;
      }
      expect(cur.streak).toBe(7);
      expect(fired).toBe(0);
    });

    it('replays and lost streaks never fire', () => {
      const { m } = run(7);
      expect(applyCompletion(m, ctx({ levelId: LEVELS[0].id }), D).rewards.streakMilestone).toBeNull();
    });
  });
});
