/**
 * Mode records and settings, saved under their own localStorage key. Stored data is untrusted:
 * the loader validates every field, clamps numbers and never throws.
 */
import { useSyncExternalStore } from 'react';
import { clampNum, isRecord, loadJson, saveJson } from '../util/sanitize';
import { applyClear, validWeekId, type WeekId, type WeekRecord } from './weekly';

export const MODES_KEY = 'cutwise.modes.v1';
export const BOARD_SIZE = 3;

export interface OrderSeed {
  seed: number;
  difficulty: number;
}

export interface ModesData {
  /** "Relaxed timing": timed modes have no time limit (WCAG 2.2.1). */
  relaxed: boolean;
  commissions: { done: number; nextSeed: number; board: OrderSeed[] };
  timeAttackBest: number;
  rushBest: { solved: number; streak: number };
  /** Speed Cut: best score (planks + at-par bonuses) and the planks solved in that run. */
  speedBest: { score: number; solved: number };
  /** Zen: planks finished in total and the current (adaptive) difficulty. */
  zen: { made: number; level: number };
  /** Weekly Boss Plank records, newest week first (at most WEEKS_KEPT). */
  weekly: WeekRecord[];
}

export const ZEN_MIN = 1;
export const ZEN_MAX = 6;
export const ZEN_START = 2;
export const WEEKS_KEPT = 104;

const floorInt = (v: unknown, lo: number, hi: number, fallback: number) => Math.floor(clampNum(v, lo, hi, fallback));

/** Difficulty rises gently with completed commissions: 1.5 → 7. */
export const commissionDifficulty = (done: number) => Math.min(7, 1.5 + Math.floor(done / 2) * 0.5);

function fillBoard(board: OrderSeed[], done: number, nextSeed: number): { board: OrderSeed[]; nextSeed: number } {
  const out = board.slice(0, BOARD_SIZE);
  while (out.length < BOARD_SIZE) out.push({ seed: nextSeed++, difficulty: commissionDifficulty(done) });
  return { board: out, nextSeed };
}

export function defaultModes(): ModesData {
  const { board, nextSeed } = fillBoard([], 0, 1);
  return { relaxed: false, commissions: { done: 0, nextSeed, board }, timeAttackBest: 0, rushBest: { solved: 0, streak: 0 }, speedBest: { score: 0, solved: 0 }, zen: { made: 0, level: ZEN_START }, weekly: [] };
}

export function sanitizeModes(raw: unknown): ModesData {
  if (!isRecord(raw)) return defaultModes();
  const r = raw;
  const c = isRecord(r.commissions) ? r.commissions : {};
  const rb = isRecord(r.rushBest) ? r.rushBest : {};
  const done = floorInt(c.done, 0, 1e6, 0);
  const board: OrderSeed[] = [];
  if (Array.isArray(c.board)) {
    for (const o of c.board.slice(0, 16)) {
      if (board.length >= BOARD_SIZE) break;
      if (!isRecord(o)) continue;
      const e = o;
      const diff = typeof e.difficulty === 'number' && Number.isFinite(e.difficulty) ? Math.min(10, Math.max(1, Math.round(e.difficulty * 2) / 2)) : 0;
      if (!diff) continue;
      board.push({ seed: floorInt(e.seed, 0, 0xffffffff, 0), difficulty: diff });
    }
  }
  const sb = isRecord(r.speedBest) ? r.speedBest : {};
  const z = isRecord(r.zen) ? r.zen : {};
  const weekly: WeekRecord[] = [];
  if (Array.isArray(r.weekly)) {
    const seen = new Set<number>();
    for (const w of r.weekly.slice(0, 400)) {
      if (!isRecord(w)) continue;
      const week = typeof w.week === 'number' ? w.week : 0;
      if (!validWeekId(week) || seen.has(week)) continue;
      seen.add(week);
      weekly.push({
        week,
        stars: floorInt(w.stars, 0, 3, 0) as WeekRecord['stars'],
        cuts: floorInt(w.cuts, 0, 99, 0),
        score: floorInt(w.score, 0, 5000, 0),
        paid: floorInt(w.paid, 0, 3, 0),
      });
    }
    weekly.sort((a, b) => b.week - a.week);
  }
  const filled = fillBoard(board, done, floorInt(c.nextSeed, 1, 0xfffffff0, 1 + done + BOARD_SIZE));
  return {
    relaxed: r.relaxed === true,
    commissions: { done, ...filled },
    timeAttackBest: floorInt(r.timeAttackBest, 0, 9999, 0),
    rushBest: { solved: floorInt(rb.solved, 0, 9999, 0), streak: floorInt(rb.streak, 0, 9999, 0) },
    speedBest: { score: floorInt(sb.score, 0, 9999, 0), solved: floorInt(sb.solved, 0, 9999, 0) },
    zen: { made: floorInt(z.made, 0, 1e6, 0), level: Math.round(clampNum(z.level, ZEN_MIN, ZEN_MAX, ZEN_START) * 2) / 2 },
    weekly: weekly.slice(0, WEEKS_KEPT),
  };
}

const load = (): ModesData => sanitizeModes(loadJson(MODES_KEY, 20_000));

class ModesStore {
  private data = load();
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  get = () => this.data;

  update(fn: (d: ModesData) => ModesData) {
    this.data = sanitizeModes(fn(this.data));
    saveJson(MODES_KEY, this.data); // storage unavailable: records live in memory
    for (const l of this.listeners) l();
  }

  /** One more zen plank finished; the difficulty it leaves behind. */
  zenSolved(level: number) {
    this.update((d) => ({ ...d, zen: { made: d.zen.made + 1, level } }));
  }

  /** Records a weekly boss plank clear; returns the chips due and whether it beat the week's best. */
  weeklyCleared(week: WeekId, r: { stars: 1 | 2 | 3; cuts: number; score: number }) {
    const prev = this.data.weekly.find((w) => w.week === week);
    const out = applyClear(prev, week, r);
    this.update((d) => ({ ...d, weekly: [out.record, ...d.weekly.filter((w) => w.week !== week)] }));
    return { chips: out.chips, newBest: out.newBest, previous: prev };
  }

  /** Replaces a completed order and advances difficulty. */
  completeOrder(seed: number) {
    this.update((d) => {
      const done = d.commissions.done + 1;
      const rest = d.commissions.board.filter((o) => o.seed !== seed);
      if (rest.length === d.commissions.board.length) return d;
      const next = { seed: d.commissions.nextSeed, difficulty: commissionDifficulty(done) };
      return { ...d, commissions: { done, nextSeed: d.commissions.nextSeed + 1, board: [...rest, next] } };
    });
  }
}

export const modesStore = new ModesStore();
export const useModes = () => useSyncExternalStore(modesStore.subscribe, modesStore.get);
