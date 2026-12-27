import { describe, expect, it } from 'vitest';
import { runSolution } from '../../src/game/engine/solutionRunner';
import { isFallback } from '../../src/game/modes/generator';
import { defaultModes, modesStore, sanitizeModes, ZEN_MAX, ZEN_MIN } from '../../src/game/modes/store';
import { applyClear, CLEAR_CHIPS, daysLeft, makeWeekly, THREE_STAR_CHIPS, weekOf, WEEKLY_CUTS } from '../../src/game/modes/weekly';
import { ZEN_CHIPS, zenNext } from '../../src/game/modes/zen';

describe('ISO weeks', () => {
  it('matches known dates', () => {
    expect(weekOf(new Date(2026, 11, 27)).id).toBe(202652); // Sunday
    expect(weekOf(new Date(2026, 11, 28)).id).toBe(202653); // Monday: 2026 has 53 ISO weeks
    expect(weekOf(new Date(2027, 0, 3)).id).toBe(202653);
    expect(weekOf(new Date(2027, 0, 4)).id).toBe(202701);
    expect(weekOf(new Date(2021, 0, 3)).id).toBe(202053);
    expect(weekOf(new Date(2024, 11, 30)).id).toBe(202501);
  });
  it('ends on the next Monday and counts days left', () => {
    const w = weekOf(new Date(2026, 11, 23, 15)); // Wednesday
    expect(w.endsAt).toEqual(new Date(2026, 11, 28));
    expect(daysLeft(w, new Date(2026, 11, 23, 15))).toBe(5);
    expect(daysLeft(w, new Date(2026, 11, 27, 23))).toBe(1);
  });
});

describe('weekly boss plank', () => {
  it('52 consecutive weeks: hard, solvable at par and never the fallback', () => {
    for (let wk = 1; wk <= 52; wk++) {
      const g = makeWeekly(202600 + wk);
      expect(isFallback(g), `week ${wk}`).toBe(false);
      expect(g.level.parCuts).toBe(WEEKLY_CUTS);
      expect(g.zeroWaste).toBe(true);
      const run = runSolution(g.level);
      expect(run.errors, `week ${wk}`).toEqual([]);
      expect(run.report.solved, `week ${wk}`).toBe(true);
      expect(run.cuts, `week ${wk}`).toBe(WEEKLY_CUTS);
    }
  }, 120_000);
  it('is identical for every player and differs between weeks', () => {
    expect(makeWeekly(202652)).toEqual(makeWeekly(202652));
    expect(JSON.stringify(makeWeekly(202652).level)).not.toBe(JSON.stringify(makeWeekly(202651).level));
  });
});

describe('weekly rewards', () => {
  it('pays the clear once, the three-star bonus once, and keeps the best', () => {
    const a = applyClear(undefined, 202652, { stars: 1, cuts: 6, score: 700 });
    expect(a.chips).toBe(CLEAR_CHIPS);
    expect(a.newBest).toBe(true);
    const b = applyClear(a.record, 202652, { stars: 1, cuts: 5, score: 720 });
    expect(b.chips).toBe(0);
    expect(b.record.cuts).toBe(5);
    const c = applyClear(b.record, 202652, { stars: 3, cuts: 4, score: 1000 });
    expect(c.chips).toBe(THREE_STAR_CHIPS);
    const d = applyClear(c.record, 202652, { stars: 2, cuts: 5, score: 900 });
    expect(d.chips).toBe(0);
    expect(d.newBest).toBe(false);
    expect(d.record.stars).toBe(3);
    expect(applyClear(undefined, 202652, { stars: 3, cuts: 4, score: 1000 }).chips).toBe(CLEAR_CHIPS + THREE_STAR_CHIPS);
  });
  it('store keeps one record per week, newest first', () => {
    modesStore.weeklyCleared(202650, { stars: 2, cuts: 5, score: 800 });
    modesStore.weeklyCleared(202651, { stars: 3, cuts: 4, score: 1000 });
    modesStore.weeklyCleared(202650, { stars: 3, cuts: 4, score: 1000 });
    expect(modesStore.get().weekly.map((w) => [w.week, w.stars])).toEqual([[202651, 3], [202650, 3]]);
  });
});

describe('zen', () => {
  it('adapts by at most half a step and stays in range', () => {
    expect(zenNext(3, 3, 0)).toBe(3.5);
    expect(zenNext(3, 3, 1)).toBe(2.5);
    expect(zenNext(3, 2, 0)).toBe(3);
    expect(zenNext(3, 1, 0)).toBe(2.5);
    expect(zenNext(ZEN_MAX, 3, 0)).toBe(ZEN_MAX);
    expect(zenNext(ZEN_MIN, 1, 2)).toBe(ZEN_MIN);
    expect(ZEN_CHIPS).toBe(2);
  });
});

describe('sanitizers for zen and weekly', () => {
  it('defaults and junk', () => {
    expect(defaultModes().zen).toEqual({ made: 0, level: 2 });
    for (const junk of [{ zen: 5, weekly: 'x' }, { zen: [], weekly: [1, null, 'a'] }]) {
      const d = sanitizeModes(junk);
      expect(d.zen).toEqual({ made: 0, level: 2 });
      expect(d.weekly).toEqual([]);
    }
  });
  it('clamps, drops bad or duplicate weeks and sorts', () => {
    const d = sanitizeModes({
      zen: { made: -5, level: 99 },
      weekly: [
        { week: 202601, stars: 9, cuts: 1e9, score: -1, paid: 7 },
        { week: 202660, stars: 1 },
        { week: 202610, stars: 2, cuts: 5, score: 800, paid: 1 },
        { week: 202610, stars: 3 },
        { week: 'x' },
      ],
    });
    expect(d.zen).toEqual({ made: 0, level: ZEN_MAX });
    expect(d.weekly).toEqual([
      { week: 202610, stars: 2, cuts: 5, score: 800, paid: 1 },
      { week: 202601, stars: 3, cuts: 99, score: 0, paid: 3 },
    ]);
  });
});
