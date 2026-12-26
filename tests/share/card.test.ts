import { describe, expect, it } from 'vitest';
import { boundsOf, fitRect, shareFileName, shareText, slug } from '../../src/game/share/layout';

describe('share layout', () => {
  it('computes bounds across polygons', () => {
    expect(boundsOf([[[1, 2], [4, 2], [4, 7]], [[-1, 0], [0, 1]]])).toEqual({ x: -1, y: 0, w: 5, h: 7 });
    expect(boundsOf([])).toBeNull();
  });

  it('fits content centred, uniform scale, respecting pad and max scale', () => {
    const f = fitRect({ x: 0, y: 0, w: 10, h: 20 }, { x: 100, y: 100, w: 400, h: 400 }, 50);
    expect(f.scale).toBeCloseTo(15); // 300/20
    expect(f.ox).toBeCloseTo(100 + (400 - 150) / 2);
    expect(f.oy).toBeCloseTo(100 + 50);
    expect(fitRect({ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 400, h: 400 }, 0, 60).scale).toBe(60);
  });

  it('offsets for content not at the origin', () => {
    const f = fitRect({ x: 3, y: 4, w: 2, h: 2 }, { x: 0, y: 0, w: 100, h: 100 }, 0);
    expect(f.scale).toBe(50);
    expect(3 * f.scale + f.ox).toBeCloseTo(0);
    expect(4 * f.scale + f.oy).toBeCloseTo(0);
  });

  it('slugs labels into filenames', () => {
    expect(slug('Level 12')).toBe('level-12');
    expect(slug('  Daily · Cut #3!  ')).toBe('daily-cut-3');
    expect(slug('✂✂')).toBe('level');
    expect(shareFileName('Level 12')).toBe('cutwise-level-12.png');
  });

  it('composes share text, with plural, under-par and optional url', () => {
    expect(shareText('Level 12', 4, 3, false, '')).toBe('I cut Level 12 in 4 cuts — 3★. Cut smart. Waste less.');
    expect(shareText('Level 1', 1, 3, true, '')).toBe('I cut Level 1 in 1 cut — 3★, under par. Cut smart. Waste less.');
    expect(shareText('Level 2', 2, 2, false, 'https://example.test')).toMatch(/Waste less\. https:\/\/example\.test$/);
    expect(shareText('Level 2', 2, 2, false)).not.toMatch(/http/);
  });
});
