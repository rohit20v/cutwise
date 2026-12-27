import { describe, expect, it } from 'vitest';
import { emptyMeta, type MetaState } from '../../src/game/meta/state';
import { TITLE_IDS } from '../../src/game/meta/titleIds';
import { equippedTitleName, TITLES, titleById, titleUnlocked } from '../../src/game/meta/titles';
import { ACHIEVEMENT_IDS } from '../../src/game/meta/achievementIds';
import { rankXp } from '../../src/game/meta/rank';

const withMeta = (over: Partial<MetaState>): MetaState => ({ ...emptyMeta(), ...over });

describe('titles', () => {
  it('ids match the definitions exactly, and are unique', () => {
    expect([...TITLE_IDS]).toEqual(TITLES.map((t) => t.id));
    expect(new Set(TITLE_IDS).size).toBe(TITLE_IDS.length);
  });

  it('are locked on a fresh save and say how to earn them', () => {
    for (const t of TITLES) {
      expect(t.test(emptyMeta()), t.id).toBe(false);
      expect(t.how.length).toBeGreaterThan(10);
    }
  });

  it('only depend on achievements that exist', () => {
    const all = Object.fromEntries(ACHIEVEMENT_IDS.map((id) => [id, '2026-01-01']));
    for (const t of TITLES) {
      if (!['boss-breaker', 'stamp-collector', 'master-craftsman', 'master-joiner'].includes(t.id)) expect(t.test(withMeta({ achievements: all })), t.id).toBe(true);
    }
  });

  it('unlock from chapters, stamps and rank', () => {
    expect(titleUnlocked(withMeta({ chapters: ['a', 'b', 'c', 'd'] }), 'boss-breaker')).toBe(false);
    expect(titleUnlocked(withMeta({ chapters: ['a', 'b', 'c', 'd', 'e'] }), 'boss-breaker')).toBe(true);
    expect(titleUnlocked(withMeta({ stamps: Array(10).fill('x') }), 'stamp-collector')).toBe(true);
    expect(titleUnlocked(withMeta({ stamps: Array(49).fill('x') }), 'master-craftsman')).toBe(false);
    expect(titleUnlocked(withMeta({ xp: rankXp(15) }), 'master-joiner')).toBe(true);
    expect(titleUnlocked(withMeta({ xp: rankXp(14) }), 'master-joiner')).toBe(false);
    expect(titleUnlocked(emptyMeta(), 'nope')).toBe(false);
  });

  it('show on the nameplate only while equipped and unlocked', () => {
    const m = withMeta({ title: 'night-owl', achievements: { 'chapter-nightshift': '2026-01-01' } });
    expect(equippedTitleName(m)).toBe(titleById('night-owl')!.name);
    expect(equippedTitleName({ ...m, achievements: {} })).toBe('');
    expect(equippedTitleName(emptyMeta())).toBe('');
  });
});
