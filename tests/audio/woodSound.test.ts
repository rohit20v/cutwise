import { describe, expect, it } from 'vitest';
import { woodSound, WOOD_MATERIALS } from '../../src/game/audio/woodSound';
import { ALL_LEVELS } from '../../src/game/levels/levelRegistry';

describe('woodSound', () => {
  it('has a profile for every material used by a level', () => {
    const used = new Set(ALL_LEVELS.map((l) => l.plank.material));
    for (const m of used) expect(WOOD_MATERIALS).toContain(m);
  });
  it('profiles differ and are sane', () => {
    const seen = new Set(WOOD_MATERIALS.map((m) => JSON.stringify(woodSound(m))));
    expect(seen.size).toBe(WOOD_MATERIALS.length);
    for (const m of WOOD_MATERIALS) {
      const p = woodSound(m);
      for (const v of [p.bright, p.q, p.decay, p.pitch, p.thud]) expect(v).toBeGreaterThan(0);
    }
    expect(woodSound('log').bright).toBeLessThan(woodSound('pine').bright);
  });
  it('unknown → default', () => {
    expect(woodSound('unobtainium')).toBe(woodSound(null));
    expect(woodSound('toString')).toBe(woodSound(undefined));
  });
});
