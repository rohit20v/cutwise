import { describe, expect, it } from 'vitest';
import { CATALOG, DEFAULT_IDS, SHOP_SPECIES } from '../../src/game/meta/catalog';
import { DEFAULT_EQUIPPED, resolveEquipped, textureFor } from '../../src/game/meta/cosmetics';
import { MAX_RANK, rankForXp, rankProgress, rankXp, unlocksAtRank } from '../../src/game/meta/rank';
import { buy, equip } from '../../src/game/meta/shop';
import { emptyMeta } from '../../src/game/meta/state';
import { TOOL_INFO } from '../../src/game/engine/tools';

const D = '2026-01-02';
const rich = { ...emptyMeta(), chips: 1000, xp: rankXp(10) };

describe('shop', () => {
  it('defaults reproduce the original look', () => {
    expect(DEFAULT_EQUIPPED).toEqual({
      bench: { surface: 0x2a2b27, grid: 0xf3efe6 },
      blade: { body: 0xc9ccd1, rim: 0xdfe2e6, hub: 0xd98245 },
      dust: [0xe9cf9f, 0xd9b47c, 0xf3e2bf, 0xc89a5f],
    });
  });

  it('catalogue ids are unique and one default per slot', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
    for (const [slot, id] of Object.entries(DEFAULT_IDS)) expect(CATALOG.find((i) => i.id === id)).toMatchObject({ slot, price: 0 });
  });

  it('buys, deducts chips, equips and unlocks collector', () => {
    let m = rich;
    for (const id of SHOP_SPECIES.slice(0, 3)) {
      const r = buy(m, id, D);
      expect(r.ok).toBe(true);
      if (r.ok) m = r.meta;
    }
    expect(m.equipped.wood).toBe(SHOP_SPECIES[2]);
    expect(m.achievements['collector-3']).toBe(D);
    expect(m.chips).toBeLessThan(1000);
  });

  it('refuses when owned, short of chips, or under rank', () => {
    const r = buy(rich, 'cherry', D);
    if (!r.ok) throw new Error('buy failed');
    expect(buy(r.meta, 'cherry', D)).toEqual({ ok: false, reason: 'owned' });
    expect(buy({ ...rich, chips: 5 }, 'cherry', D)).toEqual({ ok: false, reason: 'chips' });
    expect(buy({ ...rich, xp: 0 }, 'ebony', D)).toEqual({ ok: false, reason: 'rank' });
    expect(buy(rich, 'steel', D)).toEqual({ ok: false, reason: 'unknown' });
  });

  it('equips only owned items; defaults restore the original', () => {
    expect(equip(rich, 'cherry')).toBe(rich);
    const r = buy(rich, 'brass', D);
    if (!r.ok) throw new Error();
    expect(equip(r.meta, 'steel').equipped.blade).toBe('steel');
    expect(resolveEquipped(r.meta.equipped).blade.body).toBe(0xc9a45a);
  });

  it('species replace plank woods but never logs', () => {
    expect(textureFor('oak', 'cherry')).toBe('cherry');
    expect(textureFor('pine', 'level')).toBe('pine');
    expect(textureFor('log', 'ebony')).toBe('log');
  });
});

describe('rank', () => {
  it('is monotonic with a gentle curve and gates match TOOL_INFO', () => {
    for (let r = 2; r <= MAX_RANK; r++) expect(rankXp(r)).toBeGreaterThan(rankXp(r - 1));
    expect(rankForXp(0)).toBe(1);
    expect(rankForXp(rankXp(7))).toBe(7);
    expect(rankForXp(rankXp(7) - 1)).toBe(6);
    expect(rankForXp(1e9)).toBe(MAX_RANK);
    expect(rankProgress(1e9).span).toBe(0);
    expect(unlocksAtRank(3)).toEqual(expect.arrayContaining(['Jigsaw tool', 'Workshop Rules track']));
    expect(unlocksAtRank(5)).toContain('Chisel tool');
    expect(unlocksAtRank(7)).toContain('Glue tool');
    expect(TOOL_INFO.glue.rank).toBe(7);
  });
});
