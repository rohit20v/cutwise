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

import { sceneTime, seasonFor } from '../../src/app/components/workshop/season';

describe('seasonFor (northern hemisphere, local date)', () => {
  const d = (y: number, m: number, day: number, h = 12) => new Date(y, m - 1, day, h);
  it('meteorological boundaries', () => {
    expect(seasonFor(d(2026, 11, 30))).toBe('autumn');
    expect(seasonFor(d(2026, 12, 1))).toBe('winter');
    expect(seasonFor(d(2027, 2, 28))).toBe('winter');
    expect(seasonFor(d(2027, 3, 1))).toBe('spring');
    expect(seasonFor(d(2027, 5, 31))).toBe('spring');
    expect(seasonFor(d(2027, 6, 1))).toBe('summer');
    expect(seasonFor(d(2027, 8, 31))).toBe('summer');
    expect(seasonFor(d(2027, 9, 1))).toBe('autumn');
    expect(seasonFor(d(2027, 1, 1))).toBe('winter');
  });
  it('garland Dec 20 to Jan 2', () => {
    expect(sceneTime(d(2026, 12, 19)).garland).toBe(false);
    expect(sceneTime(d(2026, 12, 20)).garland).toBe(true);
    expect(sceneTime(d(2027, 1, 2)).garland).toBe(true);
    expect(sceneTime(d(2027, 1, 3)).garland).toBe(false);
  });
  it('pumpkins Oct 25 to 31 only', () => {
    expect(sceneTime(d(2026, 10, 24)).pumpkins).toBe(false);
    expect(sceneTime(d(2026, 10, 25)).pumpkins).toBe(true);
    expect(sceneTime(d(2026, 10, 31)).pumpkins).toBe(true);
    expect(sceneTime(d(2026, 11, 1)).pumpkins).toBe(false);
  });
  it('evening from 19:00 until 05:59', () => {
    expect(sceneTime(d(2026, 6, 1, 18)).evening).toBe(false);
    expect(sceneTime(d(2026, 6, 1, 19)).evening).toBe(true);
    expect(sceneTime(d(2026, 6, 1, 5)).evening).toBe(true);
    expect(sceneTime(d(2026, 6, 1, 6)).evening).toBe(false);
  });
});
