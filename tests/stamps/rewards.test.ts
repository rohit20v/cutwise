import { describe, expect, it } from 'vitest';
import { applyCompletion } from '../../src/game/meta/rewards';
import { stampFor, STAMP_CHIPS, STAMP_XP, type StampKind } from '../../src/game/meta/stamps';
import { emptyMeta, sanitizeMeta } from '../../src/game/meta/state';
import { ALL_LEVELS, LEVELS } from '../../src/game/levels/levelRegistry';
import { ctx } from '../meta/helpers';

const D = '2026-01-02';
const level = LEVELS[3];
const kind: StampKind = stampFor(level).kind;
/** An attempt that meets every goal / fails every goal. */
const good = { rotations: 0, undos: 0, hintsUsed: 0, maxCombo: 9, seconds: 1, result: { wastePct: 0 } };
const bad = { rotations: 9, undos: 9, hintsUsed: 3, maxCombo: 0, seconds: 9999, result: { wastePct: 0.4 } };

describe('stamp rewards', () => {
  it('reveals the goal on a first clear that misses it, and pays nothing extra', () => {
    const miss = applyCompletion(emptyMeta(), ctx({ levelId: level.id, ...bad }), D);
    const plain = applyCompletion(emptyMeta(), ctx({ levelId: 'nonexistent', ...bad }), D);
    expect(miss.rewards.stamp).toEqual({ goal: stampFor(level).goal, status: 'open', chips: STAMP_CHIPS });
    expect(miss.rewards.chips).toBe(plain.rewards.chips);
    expect(miss.meta.stamps).toEqual([]);
  });

  it(`pays ${STAMP_CHIPS} chips and ${STAMP_XP} XP once when the goal is met (${kind})`, () => {
    const missed = applyCompletion(emptyMeta(), ctx({ levelId: level.id, ...bad }), D);
    const hit = applyCompletion(emptyMeta(), ctx({ levelId: level.id, ...good }), D);
    expect(hit.rewards.stamp?.status).toBe('earned');
    expect(hit.meta.stamps).toEqual([level.id]);
    expect(hit.rewards.chips - missed.rewards.chips).toBeGreaterThanOrEqual(STAMP_CHIPS);
    const again = applyCompletion(hit.meta, ctx({ levelId: level.id, ...good }), D);
    expect(again.rewards.stamp?.status).toBe('done');
    expect(again.meta.stamps).toEqual([level.id]);
  });

  it('can be earned on a later replay of a cleared level', () => {
    const first = applyCompletion(emptyMeta(), ctx({ levelId: level.id, ...bad }), D).meta;
    const replay = applyCompletion(first, ctx({ levelId: level.id, ...good }), D);
    expect(replay.rewards.stamp?.status).toBe('earned');
    expect(replay.meta.stamps).toEqual([level.id]);
  });

  it('is not a thing outside the campaign', () => {
    for (const mode of ['commission', 'timeattack', 'rush', 'custom'] as const) {
      expect(applyCompletion(emptyMeta(), ctx({ levelId: level.id, mode, ...good }), D).rewards.stamp).toBeFalsy();
    }
  });
});

describe('stamps and title in saved state', () => {
  const [a, b] = ALL_LEVELS;
  it('keeps only cleared, known level ids', () => {
    const raw = { ...emptyMeta([a.id]), stamps: [a.id, b.id, 'bogus', 7, a.id] };
    expect(sanitizeMeta(raw, []).stamps).toEqual([a.id]);
    expect(sanitizeMeta({ ...raw, stamps: 'x' }, []).stamps).toEqual([]);
  });

  it('drops unknown or malformed titles', () => {
    expect(sanitizeMeta({ ...emptyMeta(), title: 'boss-breaker' }, []).title).toBe('boss-breaker');
    expect(sanitizeMeta({ ...emptyMeta(), title: 'sudo-god' }, []).title).toBe('');
    expect(sanitizeMeta({ ...emptyMeta(), title: { x: 1 } }, []).title).toBe('');
    expect(sanitizeMeta({ v: 1 }, []).title).toBe('');
  });
});
