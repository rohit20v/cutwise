import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { MemoryStore, ProgressManager } from '../../src/game/progression/ProgressManager';
import { emptyMeta } from '../../src/game/meta/state';

const KEY = 'cutwise.progress.v1';
const id = LEVELS[0].id;
const load = (payload: unknown) => {
  const store = new MemoryStore();
  store.set(KEY, JSON.stringify(payload));
  return new ProgressManager(store);
};
const done = { completed: true, stars: 3, bestCuts: 2, bestScore: 900, bestWastePct: 0, plays: 1, underPar: false };

describe('meta persistence', () => {
  it('migrates old saves: defaults, completed levels count as already paid out', () => {
    const pm = load({ version: 1, levels: { [id]: done }, settings: {} });
    expect(pm.meta).toEqual(emptyMeta([id]));
  });

  it('round-trips and persists purchases', () => {
    const store = new MemoryStore();
    const pm = new ProgressManager(store);
    pm.setMeta({ ...pm.meta, chips: 50, owned: ['cherry'], equipped: { ...pm.meta.equipped, wood: 'cherry' }, achievements: { 'first-cut': '2026-01-02' } });
    expect(new ProgressManager(store).meta).toMatchObject({ chips: 50, owned: ['cherry'], equipped: { wood: 'cherry' }, achievements: { 'first-cut': '2026-01-02' } });
  });

  it('never trusts stored meta: clamps, drops unknown ids, ignores unowned equips', () => {
    const pm = load({
      version: 1,
      levels: {},
      settings: {},
      meta: {
        v: 1,
        chips: -5,
        xp: 1e30,
        streak: 'x',
        bestStreak: 4,
        stats: { zeroWaste: 3.7, evil: 1 },
        cleared: [id, 'nope', id, 7],
        unaided: ['nope', id],
        achievements: { 'first-cut': '2026-01-02', bogus: '2026-01-02', 'rank-5': 'not a date', __proto__: '2026-01-02' },
        owned: ['cherry', 'steel', 'ghost', 'ebony'],
        equipped: { wood: 'padauk', blade: 'cherry', bench: 'green', dust: 'sawdust', extra: 'x' },
      },
    });
    const m = pm.meta;
    expect(m.chips).toBe(0);
    expect(m.xp).toBe(1e9);
    expect(m.streak).toBe(0);
    expect(m.bestStreak).toBe(4);
    expect(m.stats).toEqual({ zeroWaste: 4, underPar: 0, commissions: 0 });
    expect(m.cleared).toEqual([id]);
    expect(m.unaided).toEqual([id]);
    expect(Object.keys(m.achievements)).toEqual(['first-cut']);
    expect(m.owned).toEqual(['cherry', 'ebony']);
    expect(m.equipped).toEqual({ wood: 'level', blade: 'steel', bench: 'charcoal', dust: 'sawdust', theme: 'workshop' });
    expect(m).not.toHaveProperty('extra');
  });

  it('survives garbage meta and prototype pollution attempts', () => {
    for (const meta of [null, 5, 'x', [], { v: 2 }]) expect(load({ version: 1, levels: {}, settings: {}, meta }).meta).toEqual(emptyMeta());
    const pm = load(JSON.parse('{"version":1,"levels":{},"settings":{},"meta":{"v":1,"__proto__":{"chips":99},"achievements":{"__proto__":{"x":1}}}}'));
    expect(pm.meta.chips).toBe(0);
    expect(({} as Record<string, unknown>).chips).toBeUndefined();
  });

  it('reset clears meta too', () => {
    const pm = new ProgressManager(new MemoryStore());
    pm.setMeta({ ...pm.meta, chips: 9 });
    pm.resetProgress();
    expect(pm.meta.chips).toBe(0);
  });
});
