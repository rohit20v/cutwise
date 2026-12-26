import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_IDS } from '../../src/game/meta/achievementIds';
import { ACHIEVEMENTS } from '../../src/game/meta/achievements';

describe('achievement ids', () => {
  it('match the definitions exactly', () => {
    expect([...ACHIEVEMENT_IDS]).toEqual(ACHIEVEMENTS.map((a) => a.id));
  });
});
