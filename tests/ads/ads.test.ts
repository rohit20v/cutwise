import { afterEach, describe, expect, it, vi } from 'vitest';
import { ads, setProvider, type AdProvider, type RewardOutcome } from '../../src/game/ads/ads';
import { watchForHint, watchForItem as watchItemFlow } from '../../src/game/ads/flows';
import { addHintUnlock, FREE_HINTS_PER_DAY, HINT_CHIP_COST, hintsLeft, payChipsForHint, spendHint } from '../../src/game/meta/hints';
import { grantAdHint, hintsRemaining, refreshRentals } from '../../src/game/meta/meta';
import { progress } from '../../src/game/progression/ProgressManager';
import { equip, expireRentals, isOwned, rentItem, watchForItem } from '../../src/game/meta/shop';
import { emptyMeta, MAX_RENTAL_MS, sanitizeMeta } from '../../src/game/meta/state';

const H = 3_600_000;
const NOW = Date.UTC(2026, 5, 1, 12);

describe('daily hints', () => {
  it('gives 2 free unlocks per day and counts them down', () => {
    let m = emptyMeta();
    expect(hintsLeft(m, '2026-06-01')).toBe(FREE_HINTS_PER_DAY);
    m = spendHint(m, '2026-06-01')!;
    m = spendHint(m, '2026-06-01')!;
    expect(hintsLeft(m, '2026-06-01')).toBe(0);
    expect(spendHint(m, '2026-06-01')).toBeNull();
  });

  it('resets on the next local date, not before', () => {
    let m = emptyMeta();
    m = spendHint(spendHint(m, '2026-06-01')!, '2026-06-01')!;
    expect(hintsLeft(m, '2026-06-01')).toBe(0);
    expect(hintsLeft(m, '2026-06-02')).toBe(2);
    expect(spendHint(m, '2026-06-02')!.hints).toEqual({ day: '2026-06-02', used: 1, extra: 0 });
  });

  it('extra unlocks (ad or chips) last for the day only', () => {
    let m = emptyMeta();
    m = spendHint(spendHint(m, 'd1')!, 'd1')!;
    m = addHintUnlock(m, 'd1');
    expect(hintsLeft(m, 'd1')).toBe(1);
    expect(hintsLeft(m, 'd2')).toBe(2);
  });

  it('chips fallback costs 25 and needs the chips', () => {
    expect(payChipsForHint({ ...emptyMeta(), chips: HINT_CHIP_COST - 1 }, 'd')).toBeNull();
    const m = payChipsForHint({ ...emptyMeta(), chips: 30 }, 'd')!;
    expect(m.chips).toBe(5);
    expect(m.hints.used).toBe(1);
    expect(hintsLeft(m, 'd')).toBe(FREE_HINTS_PER_DAY); // paid unlock is added and spent
  });

  it('rolls over at local midnight (meta API)', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 5, 1, 23, 59, 59));
      const before = hintsRemaining();
      grantAdHint(); // +1 extra, -1 used: net unchanged today
      expect(hintsRemaining()).toBe(before);
      progress.setMeta(spendHint(spendHint(progress.meta, '2026-06-01')!, '2026-06-01')!);
      expect(hintsRemaining()).toBe(0);
      vi.setSystemTime(new Date(2026, 5, 2, 0, 0, 0));
      expect(hintsRemaining()).toBe(2);
    } finally {
      vi.useRealTimers();
      progress.resetProgress();
    }
  });
});

describe('ad unlocks', () => {
  const ranked = { ...emptyMeta(), xp: 1e6 };

  it('"ads" items count watches and become owned forever at the threshold', () => {
    let m = ranked;
    expect(isOwned(m, 'kyoto', NOW)).toBe(false);
    for (const n of [1, 2]) {
      const r = watchForItem(m, 'kyoto')!;
      expect(r).toMatchObject({ watched: n, total: 3, owned: false });
      m = r.meta;
    }
    const last = watchForItem(m, 'kyoto')!;
    expect(last).toMatchObject({ watched: 3, owned: true });
    expect(last.meta.owned).toContain('kyoto');
    expect(isOwned(last.meta, 'kyoto', NOW + 100 * 24 * H)).toBe(true);
    expect(watchForItem(last.meta, 'kyoto')).toBeNull(); // already owned
    expect(equip(last.meta, 'kyoto', NOW).equipped.theme).toBe('kyoto');
  });

  it('ignores items without an ads unlock', () => {
    expect(watchForItem(ranked, 'cherry')).toBeNull();
    expect(watchForItem(ranked, 'inkpop')).toBeNull();
  });
});

describe('rentals', () => {
  const ranked = { ...emptyMeta(), xp: 1e6 };

  it('one ad rents for the unlock hours; equipping works while active', () => {
    const m = rentItem(ranked, 'inkpop', NOW)!;
    expect(m.rentals.inkpop).toBe(NOW + 24 * H);
    expect(isOwned(m, 'inkpop', NOW + 23 * H)).toBe(true);
    expect(equip(m, 'inkpop', NOW).equipped.theme).toBe('inkpop');
    expect(rentItem(ranked, 'cherry', NOW)).toBeNull();
  });

  it('expiry drops the rental and reverts the slot default', () => {
    const m = equip(rentItem(ranked, 'inkpop', NOW)!, 'inkpop', NOW);
    expect(expireRentals(m, NOW + 24 * H - 1)).toBe(m);
    const gone = expireRentals(m, NOW + 24 * H);
    expect(gone.rentals).toEqual({});
    expect(gone.equipped.theme).toBe('workshop');
    expect(isOwned(gone, 'inkpop', NOW + 24 * H)).toBe(false);
    expect(equip(gone, 'inkpop', NOW + 24 * H)).toBe(gone);
  });

  it('keeps other slots and a bought item when a rental of the same id lapses', () => {
    const m = { ...equip(rentItem(ranked, 'arcade', NOW)!, 'arcade', NOW), equipped: { ...emptyMeta().equipped, theme: 'arcade', wood: 'cherry' }, owned: ['cherry'] };
    const gone = expireRentals(m, NOW + 25 * H);
    expect(gone.equipped).toMatchObject({ theme: 'workshop', wood: 'cherry' });
  });

  it('refreshRentals reverts the stored equip', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(NOW);
      progress.setMeta(equip(rentItem({ ...progress.meta, xp: 1e6 }, 'inkpop', NOW)!, 'inkpop', NOW));
      vi.setSystemTime(NOW + 25 * H);
      refreshRentals();
      expect(progress.meta.equipped.theme).toBe('workshop');
      expect(progress.meta.rentals).toEqual({});
    } finally {
      vi.useRealTimers();
      progress.resetProgress();
    }
  });
});

describe('sanitiser (ads fields)', () => {
  const base = { v: 1, xp: 1e6 };

  it('keeps a valid rented equip, drops expired / unknown / absurd rentals', () => {
    const m = sanitizeMeta(
      { ...base, rentals: { inkpop: NOW + 5 * H, arcade: NOW - 1, cherry: NOW + H, nope: NOW + H, kyoto: NOW + H }, equipped: { theme: 'inkpop' } },
      [],
      NOW,
    );
    expect(m.rentals).toEqual({ inkpop: NOW + 5 * H });
    expect(m.equipped.theme).toBe('inkpop');
  });

  it('clamps expiries to now + 48 h and rejects non-finite', () => {
    const m = sanitizeMeta({ ...base, rentals: { inkpop: NOW + 1000 * H, arcade: Infinity } }, [], NOW);
    expect(m.rentals).toEqual({ inkpop: NOW + MAX_RENTAL_MS });
    expect(sanitizeMeta({ ...base, rentals: { inkpop: 'x', arcade: NaN } }, [], NOW).rentals).toEqual({});
  });

  it('reverts an equipped rental that has expired, and unowned ad items', () => {
    const m = sanitizeMeta({ ...base, rentals: { inkpop: NOW - 5 }, equipped: { theme: 'inkpop' } }, [], NOW);
    expect(m.equipped.theme).toBe('workshop');
    expect(sanitizeMeta({ ...base, equipped: { theme: 'kyoto' } }, [], NOW).equipped.theme).toBe('workshop');
    expect(sanitizeMeta({ ...base, owned: ['kyoto', 'workshop', 'bogus'], equipped: { theme: 'kyoto' } }, [], NOW)).toMatchObject({ owned: ['kyoto'], equipped: { theme: 'kyoto' } });
  });

  it('sanitises watches, hints and consent', () => {
    const m = sanitizeMeta({ ...base, adWatches: { kyoto: 2, cherry: 5, bogus: 1, arcade: 3 }, hints: { day: '2026-06-01', used: -4, extra: 1e12 }, adsConsent: 'yes' }, [], NOW);
    expect(m.adWatches).toEqual({ kyoto: 2 });
    expect(m.hints).toEqual({ day: '2026-06-01', used: 0, extra: 1000 });
    expect(m.adsConsent).toBe(false);
    expect(sanitizeMeta({ ...base, hints: { day: 'tomorrow' }, adsConsent: true }, [], NOW)).toMatchObject({ hints: { day: '', used: 0, extra: 0 }, adsConsent: true });
    expect(sanitizeMeta({ v: 1, adWatches: '1', rentals: [1], hints: 5 }, [], NOW)).toMatchObject({ adWatches: {}, rentals: {} });
  });

  it('old saves without ad fields get defaults; __proto__ keys are ignored', () => {
    const m = sanitizeMeta(JSON.parse('{"v":1,"rentals":{"__proto__":1,"inkpop":' + (NOW + H) + '}}'), [], NOW);
    expect(m.hints).toEqual({ day: '', used: 0, extra: 0 });
    expect(Object.keys(m.rentals)).toEqual(['inkpop']);
  });
});

describe('flows', () => {
  const provider = (outcome: RewardOutcome): AdProvider => ({
    name: 'fake',
    rewardedReady: () => true,
    showRewarded: async () => outcome,
    supportsBanner: () => false,
    showBanner: () => {},
    hideBanner: () => {},
  });
  const original = ads.provider;
  afterEach(() => {
    setProvider(original);
    progress.resetProgress();
  });

  it('only a completed ad grants the reward', async () => {
    progress.resetProgress();
    const left = hintsRemaining();
    setProvider(provider('dismissed'));
    expect(await watchForHint()).toBe('dismissed');
    expect(progress.meta.hints.extra).toBe(0);
    setProvider(provider('rewarded'));
    expect(await watchForHint()).toBe('rewarded');
    expect(hintsRemaining()).toBe(left); // granted and spent
    expect(progress.meta.hints.used).toBe(1);
  });

  it('ad watches for an item accumulate through the flow', async () => {
    progress.setMeta({ ...progress.meta, xp: 1e6 });
    setProvider(provider('rewarded'));
    expect(await watchItemFlow('kyoto')).toMatchObject({ watched: 1, total: 3, owned: false });
    await watchItemFlow('kyoto');
    expect(await watchItemFlow('kyoto')).toMatchObject({ owned: true });
    expect(progress.meta.owned).toContain('kyoto');
    expect((await watchItemFlow('inkpop')).rented).toBe(true);
    expect(progress.meta.equipped.theme).toBe('inkpop');
    expect(await watchItemFlow('cherry')).toEqual({ outcome: 'unavailable' });
  });

  it('the default provider never shows ads', async () => {
    expect(original.name).toBe('none');
    expect(original.rewardedReady()).toBe(false);
    expect(await original.showRewarded('hint')).toBe('unavailable');
  });
});
