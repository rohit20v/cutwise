import { describe, expect, it } from 'vitest';
import { defaultModes, sanitizeModes } from '../../src/game/modes/store';
import { SPEED_BEST_BONUS, SPEED_CHIP_CAP, speedChips, speedCutLevel, speedPoints } from '../../src/game/modes/speedcut';

describe('speed cut', () => {
  it('scores 2 at par or better, 1 over par', () => {
    expect(speedPoints(1, 1)).toBe(2);
    expect(speedPoints(1, 2)).toBe(2);
    expect(speedPoints(3, 2)).toBe(1);
  });

  it('pays 1 chip a plank, capped, with a bonus for a new record', () => {
    expect(speedChips(0, false)).toBe(0);
    expect(speedChips(5, false)).toBe(5);
    expect(speedChips(99, false)).toBe(SPEED_CHIP_CAP);
    expect(speedChips(5, true)).toBe(5 + SPEED_BEST_BONUS);
  });

  it('generates deterministic, solvable small planks fast (next round is prepared in the background)', () => {
    const t0 = performance.now();
    const levels = Array.from({ length: 40 }, (_, i) => speedCutLevel(12345, i + 1));
    const per = (performance.now() - t0) / 40;
    expect(speedCutLevel(12345, 7).id).toBe(levels[6].id);
    expect(JSON.stringify(speedCutLevel(12345, 7).target)).toBe(JSON.stringify(levels[6].target));
    for (const [i, l] of levels.entries()) {
      expect(l.solution.length).toBeGreaterThan(0);
      expect(l.parCuts).toBeLessThanOrEqual(i + 1 < 4 ? 1 : 2);
    }
    console.info(`speedcut generation: ${per.toFixed(2)} ms/level`);
    expect(per).toBeLessThan(50);
  });

  it('sanitizes the stored record', () => {
    expect(defaultModes().speedBest).toEqual({ score: 0, solved: 0 });
    expect(sanitizeModes({ speedBest: { score: -3, solved: 'x' } }).speedBest).toEqual({ score: 0, solved: 0 });
    expect(sanitizeModes({ speedBest: { score: 1e99, solved: 12.7 } }).speedBest).toEqual({ score: 9999, solved: 12 });
    expect(sanitizeModes({ speedBest: 'no' }).speedBest).toEqual({ score: 0, solved: 0 });
  });
});
