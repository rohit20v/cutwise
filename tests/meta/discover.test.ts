import { describe, expect, it } from 'vitest';
import { requiredRank, WORKSHOP_LEVELS } from '../../src/game/levels/levelRegistry';
import { opensWorkshop, rankXp, workshopTiers } from '../../src/game/meta/rank';
import { emptyMeta, sanitizeMeta } from '../../src/game/meta/state';
import { MemoryStore, ProgressManager } from '../../src/game/progression/ProgressManager';

const withXp = (xp: number) => {
  const store = new MemoryStore();
  const pm = new ProgressManager(store);
  pm.setMeta({ ...pm.meta, xp });
  return { pm, store };
};

describe('seen tools', () => {
  it('records a tool once and persists it', () => {
    const { pm, store } = withXp(0);
    pm.markToolUsed('chisel');
    pm.markToolUsed('chisel');
    expect(pm.meta.tools).toEqual(['chisel']);
    expect(new ProgressManager(store).meta.tools).toEqual(['chisel']);
  });

  it('sanitises saved data: unknown ids dropped, counts clamped, missing fields default', () => {
    const m = sanitizeMeta({ v: 1, tools: ['glue', 'glue', 'laser', 7], seen: { logs: -4, workshop: 1e9 } }, []);
    expect(m.tools).toEqual(['glue']);
    expect(m.seen).toEqual({ logs: 0, workshop: 99 });
    expect(sanitizeMeta({ v: 1 }, [])).toMatchObject({ tools: [], seen: { logs: 0, workshop: 0 } });
    expect(emptyMeta().tools).toEqual([]);
  });
});

describe('side track discovery', () => {
  const tiers = [...new Set(WORKSHOP_LEVELS.map(requiredRank))].sort((a, b) => a - b);

  it('workshop tiers follow rank', () => {
    expect(workshopTiers(1)).toBe(0);
    expect(workshopTiers(tiers[0])).toBe(1);
    expect(workshopTiers(99)).toBe(tiers.length);
  });

  it('a rank-up opens the workshop only when it crosses a tier', () => {
    expect(opensWorkshop(1, tiers[0] - 1)).toBe(false);
    expect(opensWorkshop(tiers[0] - 1, tiers[0])).toBe(true);
    expect(opensWorkshop(tiers[0], tiers[0])).toBe(false);
  });

  it('flags Workshop Rules as new from its rank until it is opened, and again when a tool tier arrives', () => {
    const { pm } = withXp(rankXp(1));
    expect(pm.newTracks()).toEqual([]);
    pm.setMeta({ ...pm.meta, xp: rankXp(tiers[0]) });
    expect(pm.newTracks()).toContain('workshop');
    pm.markTrackSeen('workshop');
    expect(pm.newTracks()).not.toContain('workshop');
    if (tiers[1]) {
      pm.setMeta({ ...pm.meta, xp: rankXp(tiers[1]) });
      expect(pm.newTracks()).toContain('workshop');
    }
  });
});
