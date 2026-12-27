import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/game/levels/levelTypes';
import { emptyMeta } from '../../src/game/meta/state';
import { CERT_RANKS, DECOR, DRAW_ORDER, DECOR_IDS, earnedIds, sanitizeSeen } from '../../src/app/components/workshop/decorItems';
import { rankXp } from '../../src/game/meta/rank';

describe('decor catalogue', () => {
  it('paints every item exactly once, with unique ids', () => {
    expect(DECOR_IDS.size).toBe(DECOR.length);
    expect([...DRAW_ORDER].sort()).toEqual([...DECOR_IDS].sort());
  });

  it('has one piece per chapter, in order, with a "Complete Chapter n" hint', () => {
    const ch = DECOR.filter((d) => d.group === 'chapter');
    expect(ch).toHaveLength(CHAPTERS.length);
    ch.forEach((d, i) => expect(d.hint).toBe(`Complete Chapter ${i + 1}`));
  });

  it('a new player has nothing placed', () => {
    expect(earnedIds(emptyMeta())).toEqual([]);
  });

  it('chapter pieces follow the boss bonus or the chapter achievement', () => {
    const m = { ...emptyMeta(), chapters: ['apprentice'], achievements: { 'chapter-craftsman': '2026-01-01' } };
    expect(earnedIds(m)).toEqual(['workbench', 'stool']);
  });

  it('achievement extras and rank certificates', () => {
    const m = { ...emptyMeta(), xp: rankXp(CERT_RANKS[1]), achievements: { 'first-cut': 'd', 'hoard-500': 'd' } };
    expect(earnedIds(m).sort()).toEqual(['cert1', 'cert2', 'jar', 'square']);
  });

  it('all items earned at the top', () => {
    const achievements = Object.fromEntries(['first-cut', 'zero-waste-10', 'collector-3', 'streak-10', 'hoard-500'].map((k) => [k, 'd']));
    const m = { ...emptyMeta(), xp: 1e6, chapters: CHAPTERS.map((c) => c.id), achievements };
    expect(earnedIds(m)).toHaveLength(DECOR.length);
  });
});

describe('seen store sanitiser', () => {
  it('drops junk, unknown ids and duplicates', () => {
    expect(sanitizeSeen(null)).toEqual([]);
    expect(sanitizeSeen({ ids: 'x' })).toEqual([]);
    expect(sanitizeSeen({ ids: ['workbench', 'workbench', 'nope', 3, null, '__proto__'] })).toEqual(['workbench']);
    expect(sanitizeSeen({ ids: Array(10000).fill('stool') })).toEqual(['stool']);
  });
});
