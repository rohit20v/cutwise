import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { chapter7Levels } from '../../src/game/levels/levels/chapter7';

describe('chapter 7 · Custom Orders', () => {
  it('fills campaign slots 61–70 and ends in its boss', () => {
    expect(chapter7Levels).toHaveLength(10);
    expect(LEVELS.slice(60, 70)).toEqual(chapter7Levels);
    expect(chapter7Levels.every((l) => l.id.startsWith('c7-'))).toBe(true);
    expect(chapter7Levels[9].id).toBe('c7-boss');
  });

  it('gives every level a customer story, with four recurring clients', () => {
    for (const l of chapter7Levels) {
      expect(l.story?.client, l.id).toBeTruthy();
      expect(l.story?.request.length, l.id).toBeGreaterThan(40);
      expect(l.story?.thanks.length, l.id).toBeGreaterThan(10);
      expect(l.story!.request.length, l.id).toBeLessThan(280);
    }
    const names = new Set(chapter7Levels.slice(0, 9).map((l) => l.story!.client.split(',')[0]));
    expect(names.size).toBe(4);
  });

  it('uses every tool and wood rule somewhere in the chapter', () => {
    const has = (f: (l: (typeof chapter7Levels)[number]) => boolean) => chapter7Levels.some(f);
    for (const t of ['jigsaw', 'chisel', 'glue'] as const) expect(has((l) => !!l.tools?.includes(t))).toBe(true);
    expect(has((l) => !!l.grain)).toBe(true);
    expect(has((l) => !!l.knots?.length)).toBe(true);
    expect(has((l) => !!l.flippable)).toBe(true);
    expect(has((l) => !!l.extraPlanks?.length)).toBe(true);
  });
});
