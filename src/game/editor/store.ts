/**
 * Module-level editor state: the saved library (persisted) and the working draft (kept in
 * memory so the editor reopens exactly as left after a playtest).
 */
import { scoreLevel } from '../engine/scoring';
import { runSolution } from '../engine/solutionRunner';
import { area } from '../geometry/area';
import { customLevelId, EMPTY_LAYER, MAX_LEVELS, toLevelDef, type CustomLevel, type CustomMaterial, type Layer } from './model';
import type { LevelDef, SolutionStep } from '../levels/levelTypes';
import { loadLevels, persistLevels } from './storage';

// ------------------------------------------------------------------ library

let levels: readonly CustomLevel[] | null = null;
const listeners = new Set<() => void>();

export const getLevels = (): readonly CustomLevel[] => (levels ??= loadLevels());
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function commit(next: readonly CustomLevel[]): boolean {
  const ok = persistLevels(next);
  levels = next;
  for (const l of listeners) l();
  return ok;
}

export const findLevel = (id: string | null) => (id ? getLevels().find((l) => l.id === id) : undefined);

/** Insert or replace. False when the library is full (a new level) or storage failed. */
export function putLevel(l: CustomLevel): boolean {
  const all = getLevels();
  const i = all.findIndex((x) => x.id === l.id);
  if (i < 0 && all.length >= MAX_LEVELS) return false;
  return commit(i < 0 ? [l, ...all] : all.map((x) => (x.id === l.id ? l : x)));
}

export const deleteLevel = (id: string) => commit(getLevels().filter((l) => l.id !== id));

export function duplicateLevel(id: string): string | null {
  const src = findLevel(id);
  if (!src || getLevels().length >= MAX_LEVELS) return null;
  const copy: CustomLevel = { ...src, id: customLevelId(), name: `${src.name} copy`.slice(0, 32), best: 0, updated: Date.now() };
  return putLevel(copy) ? copy.id : null;
}

export function recordBest(id: string, score: number): { newBest: boolean; previousBest: number } {
  const l = findLevel(id);
  if (!l) return { newBest: false, previousBest: 0 };
  const newBest = score > l.best;
  if (newBest) putLevel({ ...l, best: score });
  return { newBest, previousBest: l.best };
}

// ------------------------------------------------------------------ working draft

export interface Working {
  id: string | null;
  name: string;
  material: CustomMaterial;
  plank: Layer;
  target: Layer;
  verified: boolean;
  parCuts: number;
  solution: SolutionStep[];
  /** One-off message for the editor when it reopens (e.g. a playtest that could not be verified). */
  notice: string | null;
}

export const blankDraft = (): Working => ({
  id: null,
  name: '',
  material: 'oak',
  plank: EMPTY_LAYER,
  target: EMPTY_LAYER,
  verified: false,
  parCuts: 0,
  solution: [],
  notice: null,
});

export const fromSaved = (l: CustomLevel): Working => ({
  id: l.id,
  name: l.name,
  material: l.material,
  plank: { pts: l.plank, closed: true },
  target: { pts: l.target, closed: true },
  verified: l.verified,
  parCuts: l.parCuts,
  solution: l.solution,
  notice: null,
});

export const editorState: { draft: Working; view: 'draw' | 'levels' } = { draft: blankDraft(), view: 'draw' };

/** The draft as a saved level (both shapes must be closed). Keeps the best score only if the shapes are unchanged. */
export function draftToLevel(d: Working): CustomLevel | null {
  if (!d.plank.closed || !d.target.closed) return null;
  const old = findLevel(d.id);
  const same = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]) => JSON.stringify(a) === JSON.stringify(b);
  return {
    id: d.id ?? customLevelId(),
    name: d.name.trim() || 'Untitled',
    material: d.material,
    plank: d.plank.pts,
    target: d.target.pts,
    verified: d.verified,
    parCuts: d.parCuts,
    solution: d.solution,
    best: old && same(old.plank, d.plank.pts) && same(old.target, d.target.pts) ? old.best : 0,
    updated: Date.now(),
  };
}

/** Saves the draft; returns the saved level or null (shapes open / library full / storage failed). */
export function saveDraft(d: Working): CustomLevel | null {
  const l = draftToLevel(d);
  if (!l || !putLevel(l)) return null;
  d.id = l.id;
  return l;
}

/** A saved level is playable when its stored solution really solves it at par (checked with the rules, not trusted). */
export function playableDef(l: CustomLevel): LevelDef | null {
  if (!l.verified) return null;
  const def = toLevelDef(l);
  const run = runSolution(def);
  if (run.errors.length || !run.report.solved || run.cuts !== l.parCuts) return null;
  return def;
}

/** The author's result for a verified solution: par = their own cuts. */
export function authorResult(def: LevelDef) {
  const run = runSolution(def);
  return scoreLevel(run.report, run.cuts, def.parCuts, area(def.plank.shape));
}
