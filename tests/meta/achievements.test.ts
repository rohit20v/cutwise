import { describe, expect, it } from 'vitest';
import { hasAll } from '../../src/game/meta/achievements';

describe('achievement predicates', () => {
  it('an empty id list (e.g. a chapter with no levels) never counts as cleared', () => {
    expect(hasAll({ cleared: [], unaided: [] }, [])).toBe(false);
    expect(hasAll({ cleared: ['a'], unaided: ['a'] }, [], 'unaided')).toBe(false);
  });

  it('needs every id', () => {
    const m = { cleared: ['a', 'b'], unaided: ['a'] };
    expect(hasAll(m, ['a', 'b'])).toBe(true);
    expect(hasAll(m, ['a', 'c'])).toBe(false);
    expect(hasAll(m, ['a', 'b'], 'unaided')).toBe(false);
  });
});
