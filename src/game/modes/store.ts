/**
 * Mode records and settings, saved under their own localStorage key. Stored data is untrusted:
 * the loader validates every field, clamps numbers and never throws.
 */
import { useSyncExternalStore } from 'react';
import { clampNum, isRecord, loadJson, saveJson } from '../util/sanitize';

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
}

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
  return { relaxed: false, commissions: { done: 0, nextSeed, board }, timeAttackBest: 0, rushBest: { solved: 0, streak: 0 } };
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
  const filled = fillBoard(board, done, floorInt(c.nextSeed, 1, 0xfffffff0, 1 + done + BOARD_SIZE));
  return {
    relaxed: r.relaxed === true,
    commissions: { done, ...filled },
    timeAttackBest: floorInt(r.timeAttackBest, 0, 9999, 0),
    rushBest: { solved: floorInt(rb.solved, 0, 9999, 0), streak: floorInt(rb.streak, 0, 9999, 0) },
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
