import { describe, expect, it } from 'vitest';
import { BONUS_CHARGES, HAPPY_COOLDOWN_MS, HAPPY_MS, MAX_STASH, PRICES, PRIZE_RENTAL_MS, WHEEL_LOCK_MS } from '../../src/game/boosters/ids';
import { crateOdds, rollCrate, rollWheel, wheelOdds, wheelSlices, WHEEL_SLICES } from '../../src/game/boosters/loot';
import { mulberry32 } from '../../src/game/util/prng';
import { addBooster, applyPrize, chargeHappy, chargeWheel, happyActive, minutesUntil, rentableThemes, restoreStreak, spendChips, takeBooster } from '../../src/game/meta/bonus';
import { applyCompletion } from '../../src/game/meta/rewards';
import { emptyMeta, sanitizeMeta } from '../../src/game/meta/state';
import { ctx } from '../meta/helpers';

const NOW = Date.UTC(2026, 5, 1, 12);

describe('odds tables', () => {
  it('always sum to 100 and the wheel picture matches them', () => {
    for (const rent of [true, false]) {
      expect(crateOdds(rent).reduce((n, r) => n + r.pct, 0)).toBe(100);
      expect(wheelOdds(rent).reduce((n, r) => n + r.pct, 0)).toBe(100);
      const slices = wheelSlices(wheelOdds(rent));
      expect(slices).toHaveLength(WHEEL_SLICES);
      for (const r of wheelOdds(rent)) expect(slices.filter((c) => c === r.cls).length).toBe((r.pct * WHEEL_SLICES) / 100);
    }
  });

  it('crate is 60% chips (20–60), 30% booster, 10% rental', () => {
    expect(crateOdds(true).map((r) => [r.cls, r.pct])).toEqual([['chips', 60], ['booster', 30], ['rental', 10]]);
    expect(crateOdds(false).map((r) => [r.cls, r.pct])).toEqual([['chips', 70], ['booster', 30]]);
  });
});

describe('rolling', () => {
  const rentable = ['inkpop', 'arcade'];

  it('a crate is deterministic for a seed', () => {
    expect(rollCrate(mulberry32(7), rentable)).toEqual(rollCrate(mulberry32(7), rentable));
  });

  it('crate frequencies follow the odds and stay in range', () => {
    const rng = mulberry32(1234);
    const n = 20000;
    const count = { chips: 0, booster: 0, rental: 0 };
    for (let i = 0; i < n; i++) {
      const p = rollCrate(rng, rentable);
      count[p.kind]++;
      if (p.kind === 'chips') expect(p.amount).toBeGreaterThanOrEqual(20), expect(p.amount).toBeLessThanOrEqual(60);
      if (p.kind === 'rental') expect(rentable).toContain(p.itemId);
    }
    expect(count.chips / n).toBeCloseTo(0.6, 1);
    expect(count.booster / n).toBeCloseTo(0.3, 1);
    expect(count.rental / n).toBeCloseTo(0.1, 1);
  });

  it('with nothing to rent, the rental share pays chips', () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 2000; i++) expect(rollCrate(rng, []).kind).not.toBe('rental');
  });

  it('wheel pays inside its ranges and reports the class that was won', () => {
    const rng = mulberry32(5);
    for (let i = 0; i < 3000; i++) {
      const { prize, cls } = rollWheel(rng, rentable);
      if (prize.kind === 'chips') {
        const [lo, hi] = cls === 'big' ? [100, 150] : [30, 80];
        expect(prize.amount).toBeGreaterThanOrEqual(lo);
        expect(prize.amount).toBeLessThanOrEqual(hi);
      } else expect(cls).toBe(prize.kind);
    }
  });

  it('chip prices keep a crate or a full wheel from paying out more than it costs on average', () => {
    expect(0.6 * 40).toBeLessThan(PRICES.crate); // expected crate chips vs price
    expect(0.45 * 55 + 0.15 * 125).toBeLessThan(PRICES.wheelCharge * BONUS_CHARGES);
  });
});

describe('wheel', () => {
  it('needs three charges, then spins, resets and locks for an hour', () => {
    let m = emptyMeta();
    for (let i = 1; i < BONUS_CHARGES; i++) {
      const r = chargeWheel(m, NOW)!;
      expect(r.spin).toBe(false);
      m = r.meta;
      expect(m.wheel.charges).toBe(i);
    }
    const last = chargeWheel(m, NOW)!;
    expect(last.spin).toBe(true);
    expect(last.meta.wheel).toEqual({ charges: 0, readyAt: NOW + WHEEL_LOCK_MS });
    expect(chargeWheel(last.meta, NOW + WHEEL_LOCK_MS - 1)).toBeNull();
    expect(chargeWheel(last.meta, NOW + WHEEL_LOCK_MS)).not.toBeNull(); // unlimited cycles
  });

  it('countdown rounds up and never shows 0', () => {
    expect(minutesUntil(NOW + 42 * 60_000, NOW)).toBe(42);
    expect(minutesUntil(NOW + 41 * 60_000 + 1, NOW)).toBe(42);
    expect(minutesUntil(NOW + 1, NOW)).toBe(1);
  });
});

describe('Happy Hour', () => {
  it('three charges start 30 min of double chips and a cooldown of 1 h from activation', () => {
    let m = emptyMeta();
    m = chargeHappy(m, NOW)!.meta;
    m = chargeHappy(m, NOW)!.meta;
    const r = chargeHappy(m, NOW)!;
    expect(r.activated).toBe(true);
    expect(r.meta.happy).toEqual({ charges: 0, until: NOW + HAPPY_MS, readyAt: NOW + HAPPY_COOLDOWN_MS });
    expect(happyActive(r.meta, NOW + HAPPY_MS - 1)).toBe(true);
    expect(happyActive(r.meta, NOW + HAPPY_MS)).toBe(false);
    expect(chargeHappy(r.meta, NOW + HAPPY_MS + 1)).toBeNull(); // still cooling down
    expect(chargeHappy(r.meta, NOW + HAPPY_COOLDOWN_MS)).not.toBeNull();
  });
});

describe('stash, prizes and chips', () => {
  it('stash adds, takes and caps', () => {
    let m = addBooster(emptyMeta(), 'laser');
    expect(m.boosters.laser).toBe(1);
    m = takeBooster(m, 'laser')!;
    expect(m.boosters.laser).toBe(0);
    expect(takeBooster(m, 'laser')).toBeNull();
    m = { ...m, boosters: { ...m.boosters, xray: MAX_STASH } };
    expect(addBooster(m, 'xray').boosters.xray).toBe(MAX_STASH);
  });

  it('prizes: chips add (not "earned"), boosters stash, rentals last 24 h and never shorten an existing one', () => {
    const m = emptyMeta();
    expect(applyPrize(m, { kind: 'chips', amount: 40 }, NOW)).toMatchObject({ chips: 40, earned: 0 });
    expect(applyPrize(m, { kind: 'booster', id: 'golden' }, NOW).boosters.golden).toBe(1);
    const r = applyPrize(m, { kind: 'rental', itemId: 'arcade' }, NOW);
    expect(r.rentals.arcade).toBe(NOW + PRIZE_RENTAL_MS);
    const longer = { ...m, rentals: { arcade: NOW + 40 * 3_600_000 } };
    expect(applyPrize(longer, { kind: 'rental', itemId: 'arcade' }, NOW).rentals.arcade).toBe(NOW + 40 * 3_600_000);
  });

  it('rentable themes exclude owned ones', () => {
    expect(rentableThemes(emptyMeta()).sort()).toEqual(['arcade', 'inkpop']);
    expect(rentableThemes({ ...emptyMeta(), owned: ['arcade'] })).toEqual(['inkpop']);
  });

  it('spends chips only when they are there', () => {
    expect(spendChips({ ...emptyMeta(), chips: 29 }, 30)).toBeNull();
    expect(spendChips({ ...emptyMeta(), chips: 30 }, 30)!.chips).toBe(0);
  });

  it('Streak Keeper restores a broken streak but never lowers a newer one', () => {
    expect(restoreStreak({ ...emptyMeta(), streak: 0, bestStreak: 4 }, 5)).toMatchObject({ streak: 5, bestStreak: 5 });
    expect(restoreStreak({ ...emptyMeta(), streak: 6 }, 5).streak).toBe(6);
  });
});

describe('payout multipliers', () => {
  const sc = (over = {}) => ctx({ levelId: 'first-cut', result: { score: 1000, stars: 3 }, ...over });
  const base = applyCompletion(emptyMeta(), sc(), '2026-06-01').rewards;

  it('Golden Saw doubles chips and XP', () => {
    const r = applyCompletion(emptyMeta(), sc({ golden: true }), '2026-06-01').rewards;
    expect(r.chips).toBe(base.chips * 2);
    expect(r.xp).toBe(base.xp * 2);
    expect(r.chipMult).toBe(2);
  });

  it('Happy Hour doubles chips only', () => {
    const r = applyCompletion(emptyMeta(), sc({ happyHour: true }), '2026-06-01').rewards;
    expect(r.chips).toBe(base.chips * 2);
    expect(r.xp).toBe(base.xp);
  });

  it('both together are capped at ×3 chips (XP stays ×2)', () => {
    const r = applyCompletion(emptyMeta(), sc({ golden: true, happyHour: true }), '2026-06-01').rewards;
    expect(r.chips).toBe(base.chips * 3);
    expect(r.xp).toBe(base.xp * 2);
    expect(r.chipMult).toBe(3);
  });

  it('multipliers apply to the level chips only, not the chapter bonus or stamp reward', () => {
    const boss = (over = {}) => ctx({ levelId: 'c13-boss', result: { score: 1000, stars: 3 }, ...over });
    const b = applyCompletion(emptyMeta(), boss(), '2026-06-01').rewards;
    const g = applyCompletion(emptyMeta(), boss({ golden: true, happyHour: true }), '2026-06-01').rewards;
    expect(b.chapter).not.toBeNull();
    const flat = (b.chapter?.bonus ?? 0) + (b.stamp?.status === 'earned' ? b.stamp.chips : 0);
    expect(g.flatChips).toBe(flat);
    expect(b.chips - flat).toBeGreaterThan(0);
    expect(g.chips).toBe((b.chips - flat) * 3 + flat);
  });

  it('reports the streak a clear just broke, only from 3 up and only on fresh clears', () => {
    const m = { ...emptyMeta(), streak: 4, bestStreak: 4 };
    const broke = applyCompletion(m, sc({ result: { stars: 2 } }), '2026-06-01').rewards;
    expect(broke.brokenStreak).toBe(4);
    expect(applyCompletion({ ...m, streak: 2 }, sc({ result: { stars: 2 } }), '2026-06-01').rewards.brokenStreak).toBe(0);
    expect(applyCompletion(m, sc(), '2026-06-01').rewards.brokenStreak).toBe(0);
  });
});

describe('sanitiser', () => {
  const raw = (over: object) => ({ v: 1, ...over });

  it('defaults for saves from before boosters', () => {
    const m = sanitizeMeta(raw({}), [], NOW);
    expect(m.boosters).toEqual({ laser: 0, xray: 0, shield: 0, golden: 0 });
    expect(m.wheel).toEqual({ charges: 0, readyAt: 0 });
    expect(m.happy).toEqual({ charges: 0, until: 0, readyAt: 0 });
  });

  it('clamps counts, drops unknown boosters and junk', () => {
    const m = sanitizeMeta(raw({ boosters: { laser: 500, xray: -3, shield: 'x', golden: 2.6, bogus: 9 }, wheel: { charges: 9, readyAt: 'soon' }, happy: { charges: -1 } }), [], NOW);
    expect(m.boosters).toEqual({ laser: MAX_STASH, xray: 0, shield: 0, golden: 3 });
    expect('bogus' in m.boosters).toBe(false);
    expect(m.wheel).toEqual({ charges: BONUS_CHARGES - 1, readyAt: 0 });
    expect(m.happy.charges).toBe(0);
  });

  it('timestamps cannot lie further ahead than the longest wait', () => {
    const far = NOW + 400 * 24 * 3_600_000;
    const m = sanitizeMeta(raw({ wheel: { readyAt: far }, happy: { until: far, readyAt: far } }), [], NOW);
    expect(m.wheel.readyAt).toBe(NOW + WHEEL_LOCK_MS);
    expect(m.happy.until).toBe(NOW + HAPPY_MS);
    expect(m.happy.readyAt).toBe(NOW + HAPPY_COOLDOWN_MS);
    expect(sanitizeMeta(raw({ wheel: { readyAt: NaN } }), [], NOW).wheel.readyAt).toBe(0);
  });

  it('keeps sane saved values', () => {
    const m = sanitizeMeta(raw({ boosters: { laser: 2 }, wheel: { charges: 1, readyAt: NOW + 600_000 }, happy: { charges: 2, until: NOW + 60_000, readyAt: NOW + 120_000 } }), [], NOW);
    expect(m.boosters.laser).toBe(2);
    expect(m.wheel).toEqual({ charges: 1, readyAt: NOW + 600_000 });
    expect(m.happy).toEqual({ charges: 2, until: NOW + 60_000, readyAt: NOW + 120_000 });
  });
});
