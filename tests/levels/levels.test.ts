import { describe, expect, it } from 'vitest';
import { area, bounds } from '../../src/game/geometry/polygon';
import { unionAll, regionsArea, intersect, multiToPC } from '../../src/game/geometry/boolean';
import { ALL_LEVELS, LEVELS, LOG_LEVELS, WORKSHOP_LEVELS } from '../../src/game/levels/levelRegistry';
import { bossChapter, chapters, WORKSHOP_INFO, workshopUnlocked } from '../../src/game/levels/levelIndex';
import { LOG_SIDES } from '../../src/game/levels/logShapes';
import { BOARD, CHAPTERS, WORKSHOP_TRACK, type LevelDef } from '../../src/game/levels/levelTypes';
import { runSolution, solutionCutChords } from '../../src/game/engine/solutionRunner';
import { plankArea } from '../../src/game/engine/rules';
import { TOOL_INFO } from '../../src/game/engine/tools';

const planks = (l: LevelDef) => [l.plank, ...(l.extraPlanks ?? [])].map((p) => p.shape);
import { scoreLevel } from '../../src/game/engine/scoring';


describe('campaign', () => {
  it('has at least 15 levels with unique ids, grouped into chapters', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
    expect(chapters().reduce((n, c) => n + c.levels.length, 0)).toBe(LEVELS.length);
  });

  it('has thirteen chapters of ten, each ending in its boss plank', () => {
    expect(LEVELS).toHaveLength(130);
    expect(chapters().map((c) => c.levels.length)).toEqual(Array(13).fill(10));
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(13);
    for (const { chapter, levels } of chapters()) {
      expect(levels[levels.length - 1].id).toBe(chapter.boss);
      expect(bossChapter(chapter.boss)).toBe(chapter);
      expect(chapter.bonus).toBeGreaterThan(0);
    }
    expect(bossChapter('first-cut')).toBeUndefined();
  });

  it('every boss is the hardest level of its chapter', () => {
    for (const { chapter, levels } of chapters()) {
      const boss = levels[levels.length - 1];
      expect(boss.difficulty, chapter.id).toBe(Math.max(...levels.map((l) => l.difficulty)));
    }
  });

  it('keeps saved level ids and order stable (progress is keyed by id)', () => {
    expect(LEVELS.map((l) => l.id).slice(0, 3)).toEqual(['first-cut', 'stack', 'turn']);
    expect([19, 39].map((i) => LEVELS[i].id)).toEqual(['mitre-frame', 'grand-finale']);
    expect([49, 59].map((i) => LEVELS[i].id)).toEqual(['c5-boss', 'c6-boss']);
    expect([69, 79, 89, 99, 109, 119, 129].map((i) => LEVELS[i]?.id)).toEqual([7, 8, 9, 10, 11, 12, 13].map((n) => `c${n}-boss`));
  });

  it('follows the difficulty curve: rise 1–20, breather 21–25, rise again', () => {
    const d = LEVELS.map((l) => l.difficulty);
    for (const v of d) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
    }
    // 1–20: steadily rising (small dips of ≤ 0.5 allowed).
    for (let i = 1; i < Math.min(20, d.length); i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    if (d.length >= 20) expect(d[19]).toBeGreaterThanOrEqual(d[0] + 6);
    // 21–25: noticeably easier than the level-20 peak, but not trivial.
    for (let i = 20; i < Math.min(25, d.length); i++) {
      expect(d[i]).toBeLessThanOrEqual(d[19] - 2);
      expect(d[i]).toBeGreaterThanOrEqual(3.5);
    }
    // 26–40: rising again to the finale at the top of the scale.
    if (d.length > 25) {
      expect(d[25]).toBeGreaterThanOrEqual(Math.max(...d.slice(20, 25)));
      for (let i = 26; i < Math.min(40, d.length); i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    }
    if (d.length >= 40) expect(d[39]).toBeGreaterThanOrEqual(9.5);
    // 41–43: the tools are new, so the curve eases (but stays above the opening chapters).
    for (let i = 40; i < Math.min(43, d.length); i++) {
      expect(d[i]).toBeLessThanOrEqual(d[39] - 2);
      expect(d[i]).toBeGreaterThanOrEqual(5);
    }
    // 44–60: rising to the top again.
    for (let i = 43; i < Math.min(60, d.length); i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    if (d.length >= 60) expect(d[59]).toBeGreaterThanOrEqual(9.5);
    // 61+: each chapter brings one new idea, so it opens easier (≥ 6) and climbs to its boss (≥ 9).
    for (let c = 60; c < d.length; c += 10) {
      const ch = d.slice(c, c + 10);
      expect(ch[0], `chapter opening at ${c + 1}`).toBeGreaterThanOrEqual(6);
      for (let i = 1; i < ch.length; i++) expect(ch[i], `level ${c + i + 1}`).toBeGreaterThanOrEqual(ch[i - 1] - 0.5);
      expect(ch[ch.length - 1], `boss at ${c + 10}`).toBeGreaterThanOrEqual(9);
    }
  });

  it('round-log track: log material only, rising difficulty, 15°-compatible logs', () => {
    expect(LEVELS.every((l) => l.plank.material !== 'log')).toBe(true);
    const d = LOG_LEVELS.map((l) => l.difficulty);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    for (const l of LOG_LEVELS) {
      expect(l.plank.material).toBe('log');
      expect(l.coach).toBeUndefined();
    }
    expect(360 % LOG_SIDES).toBe(0);
    expect((360 / LOG_SIDES) % 15 === 0 || 15 % (360 / LOG_SIDES) === 0).toBe(true);
  });

  it('workshop track: rising difficulty and rank, every level exercises a workshop rule', () => {
    expect(WORKSHOP_LEVELS.length).toBeGreaterThanOrEqual(12);
    const d = WORKSHOP_LEVELS.map((l) => l.difficulty);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]);
    const ranks = WORKSHOP_INFO.map((l) => l.rank);
    for (let i = 1; i < ranks.length; i++) expect(ranks[i]).toBeGreaterThanOrEqual(ranks[i - 1]);
    expect(ranks[0]).toBe(WORKSHOP_TRACK.rank);
    const uses = (pred: (l: LevelDef) => boolean) => WORKSHOP_LEVELS.filter(pred).length;
    for (const tool of ['jigsaw', 'chisel', 'glue'] as const) {
      expect(uses((l) => !!l.tools?.includes(tool))).toBeGreaterThanOrEqual(2);
      expect(uses((l) => l.solution.some((s) => s.type === tool))).toBeGreaterThanOrEqual(2);
    }
    expect(uses((l) => !!l.grain)).toBeGreaterThanOrEqual(2);
    expect(uses((l) => !!l.knots?.length)).toBeGreaterThanOrEqual(2);
    expect(uses((l) => !!l.flippable && l.solution.some((s) => s.type === 'move' && s.flip))).toBeGreaterThanOrEqual(2);
    expect(uses((l) => !!l.extraPlanks?.length)).toBeGreaterThanOrEqual(2);
    for (const l of WORKSHOP_LEVELS) {
      expect(!!(l.tools?.length || l.grain || l.knots || l.flippable || l.extraPlanks), l.id).toBe(true);
      // Solutions only use tools the level offers.
      for (const s of l.solution) if (s.type === 'jigsaw' || s.type === 'chisel' || s.type === 'glue') expect(l.tools).toContain(s.type);
    }
    // Tools and wood rules stay out of chapters 1–4 and the log track (chapter 5 on brings them in).
    for (const l of [...LEVELS.slice(0, 40), ...LOG_LEVELS]) {
      expect(l.tools ?? [], l.id).toEqual([]);
      expect(l.extraPlanks ?? [], l.id).toEqual([]);
      expect(l.grain ?? l.knots ?? l.flippable).toBeUndefined();
    }
  });

  it('workshop track unlocks in order at the right workshop rank', () => {
    const none = () => false;
    const [first, second] = WORKSHOP_LEVELS;
    expect(workshopUnlocked(LEVELS[0].id, 1, none)).toBeUndefined();
    expect(workshopUnlocked(first.id, WORKSHOP_TRACK.rank - 1, none)).toBe(false);
    expect(workshopUnlocked(first.id, WORKSHOP_TRACK.rank, none)).toBe(true);
    expect(workshopUnlocked(second.id, WORKSHOP_TRACK.rank, none)).toBe(false);
    expect(workshopUnlocked(second.id, WORKSHOP_TRACK.rank, (id) => id === first.id)).toBe(true);
    const glue = WORKSHOP_LEVELS.find((l) => l.tools?.includes('glue'))!;
    const all = () => true;
    expect(workshopUnlocked(glue.id, TOOL_INFO.glue.rank - 1, (id) => id !== glue.id)).toBe(false);
    expect(workshopUnlocked(glue.id, TOOL_INFO.glue.rank, (id) => id !== glue.id)).toBe(true);
    expect(workshopUnlocked(glue.id, 1, all)).toBe(true); // completed stays open
  });

  it('keeps the coached tutorial levels first', () => {
    expect(LEVELS.slice(0, 3).map((l) => l.coach)).toEqual(['cut', 'move', 'rotate']);
    expect(LEVELS.slice(3, 40).every((l) => !l.coach)).toBe(true);
    // Chapter 5 opens with one coached level per tool.
    expect(LEVELS.slice(40, 43).map((l) => l.coach)).toEqual(['jigsaw', 'chisel', 'glue']);
    expect(LEVELS.slice(43, 60).every((l) => !l.coach)).toBe(true);
  });

  it('starts every level with unique plank geometry', () => {
    const keys = ALL_LEVELS.map((l) => JSON.stringify([l.plank.shape, l.target]));
    expect(new Set(keys).size).toBe(ALL_LEVELS.length);
  });
});

describe.each(ALL_LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('fits on the board and does not start overlapping the target', () => {
    for (const poly of [...planks(level), ...level.target]) {
      const b = bounds(poly);
      expect(b.minX).toBeGreaterThanOrEqual(0);
      expect(b.minY).toBeGreaterThanOrEqual(0);
      expect(b.maxX).toBeLessThanOrEqual(BOARD.width);
      expect(b.maxY).toBeLessThanOrEqual(BOARD.height);
    }
    const overlap = regionsArea(intersect(multiToPC(planks(level)), multiToPC(level.target)));
    expect(overlap).toBeLessThan(1e-9);
    // Planks don't overlap each other.
    expect(regionsArea(unionAll(planks(level)))).toBeCloseTo(plankArea(level), 9);
  });

  it('has enough material for the target', () => {
    const targetArea = regionsArea(unionAll(level.target));
    expect(plankArea(level)).toBeGreaterThanOrEqual(targetArea - 1e-9);
  });

  it('is solved by its intended solution at par, using the gameplay rules', () => {
    const run = runSolution(level);
    expect(run.errors).toEqual([]);
    expect(run.cuts).toBe(level.parCuts);
    expect(run.report.issues).toEqual([]);
    expect(run.report.solved).toBe(true);
    // Material is conserved by every cut. Lathe lines cross the round stock at irrational points, which the
    // boolean engine rounds to its 1e-9 grid on every cut, so a few cuts may drift by ~1e-9 there.
    const total = run.pieces.reduce((s, p) => s + area(p.shape), 0);
    if (level.lathe) expect(Math.abs(total - plankArea(level))).toBeLessThan(2e-9);
    else expect(total).toBeCloseTo(plankArea(level), 9);
    // The assembly matches essentially exactly, not just within tolerance.
    expect(run.report.missingArea).toBeLessThan(1e-6);
    expect(run.report.extraArea).toBeLessThan(1e-6);
    expect(run.report.overlapArea).toBeLessThan(1e-6);
    const result = scoreLevel(run.report, run.cuts, level.parCuts, plankArea(level));
    expect(result?.stars).toBe(3);
  });

  it('is not already solved by the uncut plank', () => {
    const run = runSolution({ ...level, solution: [] });
    expect(run.report.solved).toBe(false);
  });
});

describe('solutionCutChords (backdrop cutting plans)', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))('%s: one group per effective cut, chords inside the boards', (_id, level) => {
    const groups = solutionCutChords(level);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.reduce((s, g) => s + g.length, 0)).toBeGreaterThanOrEqual(level.parCuts);
    const b = bounds(planks(level).flat());
    for (const g of groups)
      for (const [p, q] of g)
        for (const [x, y] of [p, q]) {
          expect(x).toBeGreaterThanOrEqual(b.minX - 1e-6);
          expect(x).toBeLessThanOrEqual(b.maxX + 1e-6);
          expect(y).toBeGreaterThanOrEqual(b.minY - 1e-6);
          expect(y).toBeLessThanOrEqual(b.maxY + 1e-6);
        }
  });
});
