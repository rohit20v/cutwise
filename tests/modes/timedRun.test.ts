import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNDOS_PER_ATTEMPT } from '../../src/game/meta/undos';
import type { LevelDef } from '../../src/game/levels/levelTypes';

// timedRun pulls in .tsx modules, which this (node) tsconfig does not compile: load it untyped and
// describe just what the test touches.
interface Session {
  complete: (engine: unknown) => unknown;
  undos?: number | null;
  announceSolve?: boolean;
  targetReveal?: { ms: number; alpha: number; delayMs?: number };
}
interface GameStart {
  level: LevelDef;
  label: string;
  session: Session;
}
interface Run {
  startRound(): void;
  skip(): void;
  finishRelaxed(): void;
  dispose(): void;
  get(): { ms: number; pending: boolean; over: boolean; paid: number | null; newBest: boolean; announcement: string };
}
const TIMED_RUN = '../../src/app/components/modes/timedRun';

// timedRun reads the DOM (open dialogs, the board canvas) and browser globals: minimal stubs for node.
beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.window ??= globalThis;
  g.document ??= { hidden: false, addEventListener() {}, removeEventListener() {}, querySelector: (s: string) => (s.includes('canvas') ? {} : null) };
  g.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  const store = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
});

afterEach(() => {
  vi.useRealTimers();
});

async function speedRun(relaxed = false) {
  vi.useFakeTimers();
  const { TimedRun } = (await import(/* @vite-ignore */ TIMED_RUN)) as { TimedRun: new (kind: string, nav: unknown, relaxed: boolean) => Run };
  const starts: GameStart[] = [];
  const run = new TimedRun('speedcut', { startGame: (g: GameStart) => starts.push(g), modes() {} }, relaxed);
  run.startRound();
  const solve = (g: GameStart) => g.session.complete({ result: { cuts: g.level.parCuts, stars: 3 } });
  return { run, starts, solve };
}

describe('Speed Cut run', () => {
  it('Skip during the slide to the next plank is ignored (no lost plank, no time charged)', async () => {
    const { run, starts, solve } = await speedRun();
    solve(starts[0]);
    expect(run.get().pending).toBe(true);
    const ms = run.get().ms;
    run.skip(); // within SPEED_ADVANCE_MS of the solve
    vi.advanceTimersByTime(500);
    expect(starts.map((s) => s.label)).toEqual(['Round 1', 'Round 2']);
    expect(run.get().ms).toBe(ms);
    expect(run.get().pending).toBe(false);
    // On the new plank Skip works again (and costs time).
    run.skip();
    expect(starts).toHaveLength(3);
    expect(run.get().ms).toBeLessThan(ms);
    run.dispose();
  });

  it('keeps the per-attempt undo allowance and announces solves itself', async () => {
    const { run, starts } = await speedRun();
    const { session } = starts[0];
    // An explicit allowance (mode 'custom' alone would mean unlimited undos).
    expect(session.undos).toBe(UNDOS_PER_ATTEMPT);
    expect(session.announceSolve).toBe(false);
    expect(session.targetReveal).toMatchObject({ ms: 1000, alpha: 0.45 });
    run.dispose();
  });

  it('relaxed timing: the target never fades, and Finish run ends the run without record or chips', async () => {
    const { run, starts, solve } = await speedRun(true);
    expect(starts[0].session.targetReveal).toBeUndefined();
    solve(starts[0]);
    vi.advanceTimersByTime(500);
    run.finishRelaxed();
    const s = run.get();
    expect(s.over).toBe(true);
    expect(s.paid).toBe(0);
    expect(s.newBest).toBe(false);
    expect(s.announcement).toMatch(/^Run finished\. Score 2/);
    run.dispose();
  });

  it('Finish run does nothing with a time limit', async () => {
    const { run } = await speedRun(false);
    run.finishRelaxed();
    expect(run.get().over).toBe(false);
    run.dispose();
  });
});
