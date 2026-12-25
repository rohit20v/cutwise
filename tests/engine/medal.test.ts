import { describe, expect, it } from 'vitest';
import { scoreLevel } from '../../src/game/engine/scoring';
import { MemoryStore, ProgressManager } from '../../src/game/progression/ProgressManager';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import type { AssemblyReport } from '../../src/game/geometry/validation';

const solved = { solved: true, usedArea: 8 } as unknown as AssemblyReport;
const id = LEVELS[0].id;

describe('under par medal', () => {
  it('flags only cuts < par and adds +150', () => {
    const at = scoreLevel(solved, 3, 3, 8)!;
    const under = scoreLevel(solved, 2, 3, 8)!;
    expect(at.underPar).toBe(false);
    expect(under.underPar).toBe(true);
    expect(under.stars).toBe(3);
    expect(under.score - at.score).toBe(150);
  });
  it('is sticky in progress and counted', () => {
    const pm = new ProgressManager(new MemoryStore());
    pm.recordResult(id, scoreLevel(solved, 2, 3, 8)!);
    pm.recordResult(id, scoreLevel(solved, 5, 3, 8)!);
    expect(pm.level(id).underPar).toBe(true);
    expect(pm.underParCount()).toBe(1);
  });
  it('migrates saved data lacking the field', () => {
    const store = new MemoryStore();
    store.set('cutwise.progress.v1', JSON.stringify({ version: 1, levels: { [id]: { completed: true, stars: 3, bestCuts: 3, bestScore: 900, bestWastePct: 0, plays: 1 } }, settings: {} }));
    const pm = new ProgressManager(store);
    expect(pm.level(id).underPar).toBe(false);
    expect(pm.underParCount()).toBe(0);
    pm.recordResult(id, scoreLevel(solved, 2, 3, 8)!);
    expect(pm.level(id).underPar).toBe(true);
  });
});
