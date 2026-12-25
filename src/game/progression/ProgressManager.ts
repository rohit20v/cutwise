/**
 * Local player progress and settings. Persistence is abstracted behind `KeyValueStore`
 * so it can later move to IndexedDB, Capacitor Preferences or a server without touching
 * game code.
 */
import type { LevelResult } from '../engine/scoring';
import { ALL_LEVELS, LEVELS, LOG_LEVELS } from '../levels/levelRegistry';
import { LOG_TRACK } from '../levels/levelTypes';

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export class LocalStorageStore implements KeyValueStore {
  get(key: string) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  set(key: string, value: string) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* storage full or unavailable: progress stays in memory */
    }
  }
  remove(key: string) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>();
  get(key: string) {
    return this.m.get(key) ?? null;
  }
  set(key: string, value: string) {
    this.m.set(key, value);
  }
  remove(key: string) {
    this.m.delete(key);
  }
}

export interface LevelProgress {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestCuts: number | null;
  bestScore: number;
  /** Lowest waste fraction achieved (0..1). */
  bestWastePct: number | null;
  plays: number;
  /** Ever solved with fewer cuts than par (sticky). */
  underPar: boolean;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  cutSnapping: boolean;
  /** Volumes 0..1; `sound` is the master mute. */
  masterVolume: number;
  sfxVolume: number;
  sawVolume: number;
  uiVolume: number;
  /** Background music loop volume; 0 turns the music off. */
  musicVolume: number;
  /** Quick mute from the always-visible music button (keeps the slider value). */
  musicMuted: boolean;
  /** Which generated track plays. */
  musicTrack: 'sawdust' | 'dusk';
}

export interface ProgressData {
  version: 1;
  levels: Record<string, LevelProgress>;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  haptics: true,
  cutSnapping: true,
  masterVolume: 0.8,
  sfxVolume: 0.9,
  sawVolume: 0.7,
  uiVolume: 0.6,
  musicVolume: 0.4,
  musicMuted: false,
  musicTrack: 'sawdust',
};

const KEY = 'cutwise.progress.v1';

function emptyData(): ProgressData {
  return { version: 1, levels: {}, settings: { ...DEFAULT_SETTINGS } };
}

export function emptyLevelProgress(): LevelProgress {
  return { completed: false, stars: 0, bestCuts: null, bestScore: 0, bestWastePct: null, plays: 0, underPar: false };
}

export class ProgressManager {
  private data: ProgressData;
  private listeners = new Set<() => void>();
  private readonly store: KeyValueStore;

  constructor(store: KeyValueStore) {
    this.store = store;
    this.data = this.load();
  }

  private load(): ProgressData {
    const raw = this.store.get(KEY);
    if (!raw) return emptyData();
    try {
      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      if (parsed.version !== 1 || typeof parsed.levels !== 'object' || parsed.levels === null) return emptyData();
      return {
        version: 1,
        levels: parsed.levels,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      };
    } catch {
      return emptyData();
    }
  }

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  /** Notify immediately; persist now, or debounced for high-frequency changes (sliders). */
  private save(debounce = false) {
    // Fresh object identity for useSyncExternalStore consumers.
    this.data = { ...this.data };
    for (const l of this.listeners) l();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (debounce) this.saveTimer = setTimeout(() => this.flush(), 300);
    else this.flush();
  }

  /** Write pending changes to storage (also called when the page is hidden). */
  flush() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.store.set(KEY, JSON.stringify(this.data));
  }

  /** Write only if a debounced save is pending (never clobber storage with stale state). */
  flushPending() {
    if (this.saveTimer) this.flush();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getData = (): ProgressData => this.data;

  get settings(): Settings {
    return this.data.settings;
  }

  level(id: string): LevelProgress {
    const lp = this.data.levels[id];
    return lp ? { ...emptyLevelProgress(), ...lp, underPar: lp.underPar === true } : emptyLevelProgress();
  }

  isUnlocked(id: string): boolean {
    if (this.level(id).completed) return true;
    const i = LEVELS.findIndex((l) => l.id === id);
    if (i >= 0) return i === 0 || this.level(LEVELS[i - 1].id).completed;
    const j = LOG_LEVELS.findIndex((l) => l.id === id);
    if (j < 0) return false;
    return j === 0 ? this.level(LOG_TRACK.unlockAfter).completed : this.level(LOG_LEVELS[j - 1].id).completed;
  }

  /** Total number of levels across all tracks (for stats). */
  get levelCount(): number {
    return ALL_LEVELS.length;
  }

  /** First unlocked level that isn't completed, or the last level. */
  nextPlayable(): string {
    for (const l of LEVELS) if (this.isUnlocked(l.id) && !this.level(l.id).completed) return l.id;
    return LEVELS[LEVELS.length - 1].id;
  }

  totalStars(): number {
    return Object.values(this.data.levels).reduce((s, l) => s + l.stars, 0);
  }

  underParCount(): number {
    return Object.values(this.data.levels).filter((l) => l.underPar === true).length;
  }

  completedCount(): number {
    return Object.values(this.data.levels).filter((l) => l.completed).length;
  }

  recordResult(id: string, r: LevelResult): { newBest: boolean; previous: LevelProgress } {
    const prev = this.level(id);
    const next: LevelProgress = {
      completed: true,
      stars: Math.max(prev.stars, r.stars) as LevelProgress['stars'],
      bestCuts: prev.bestCuts === null ? r.cuts : Math.min(prev.bestCuts, r.cuts),
      bestScore: Math.max(prev.bestScore, r.score),
      bestWastePct: prev.bestWastePct === null ? r.wastePct : Math.min(prev.bestWastePct, r.wastePct),
      plays: prev.plays + 1,
      underPar: prev.underPar || r.underPar,
    };
    this.data.levels = { ...this.data.levels, [id]: next };
    this.save();
    return { newBest: r.score > prev.bestScore, previous: prev };
  }

  updateSettings(patch: Partial<Settings>) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save(true);
  }

  resetProgress() {
    this.data = { ...emptyData(), settings: this.data.settings };
    this.save();
  }
}

export const progress = new ProgressManager(new LocalStorageStore());

if (typeof document !== 'undefined') {
  const flush = () => progress.flushPending();
  document.addEventListener('visibilitychange', () => document.hidden && flush());
  globalThis.addEventListener?.('pagehide', flush);
}
