/**
 * Local player progress and settings. Persistence is abstracted behind `KeyValueStore`
 * so it can later move to IndexedDB, Capacitor Preferences or a server without touching
 * game code.
 */
import { DEV_UNLOCK_ALL } from '../../dev';
import type { LevelResult } from '../engine/scoring';
import { ALL_INFO, CAMPAIGN_INFO, LOG_INFO, workshopUnlocked } from '../levels/levelIndex';
import { rankForXp, workshopTiers } from '../meta/rank';
import type { ToolId } from '../engine/tools';
import { LOG_TRACK } from '../levels/levelTypes';
import { emptyMeta, sanitizeMeta, type MetaState } from '../meta/state';
import { clampInt, clampNum, isRecord, own } from '../util/sanitize';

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
  /** Battery saver: Auto follows the device (low battery / data saver). */
  batterySaver: 'auto' | 'on' | 'off';
  /** Motion: follow the system "reduce motion" setting, or always reduce. */
  motion: 'system' | 'reduce';
}

export interface ProgressData {
  version: 1;
  levels: Record<string, LevelProgress>;
  settings: Settings;
  /** Wood chips, XP, streaks, achievements and cosmetics (see game/meta). */
  meta: MetaState;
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
  batterySaver: 'auto',
  motion: 'system',
};

const KEY = 'cutwise.progress.v1';

function emptyData(): ProgressData {
  return { version: 1, levels: {}, settings: { ...DEFAULT_SETTINGS }, meta: emptyMeta() };
}

export function emptyLevelProgress(): LevelProgress {
  return { completed: false, stars: 0, bestCuts: null, bestScore: 0, bestWastePct: null, plays: 0, underPar: false };
}

const MAX_PAYLOAD = 256 * 1024;
const BATTERY_SAVER: readonly Settings['batterySaver'][] = ['auto', 'on', 'off'];
const MOTION: readonly Settings['motion'][] = ['system', 'reduce'];
const MUSIC_TRACKS: readonly Settings['musicTrack'][] = ['sawdust', 'dusk'];
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function nullableNum(v: unknown, min: number, max: number, int: boolean): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const c = Math.min(max, Math.max(min, v));
  return int ? Math.round(c) : c;
}
function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : v === undefined || v === null ? fallback : Boolean(v);
}

function sanitizeLevel(v: unknown): LevelProgress | null {
  if (!isRecord(v)) return null;
  return {
    completed: bool(own(v, 'completed'), false),
    stars: clampInt(own(v, 'stars'), 0, 3, 0) as LevelProgress['stars'],
    bestCuts: nullableNum(own(v, 'bestCuts'), 0, 1e6, true),
    bestScore: clampInt(own(v, 'bestScore'), 0, 1e9, 0),
    bestWastePct: nullableNum(own(v, 'bestWastePct'), 0, 1, false),
    plays: clampInt(own(v, 'plays'), 0, 1e9, 0),
    underPar: own(v, 'underPar') === true,
  };
}

function sanitizeSettings(v: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (!isRecord(v)) return s;
  const d = DEFAULT_SETTINGS;
  s.sound = bool(own(v, 'sound'), d.sound);
  s.haptics = bool(own(v, 'haptics'), d.haptics);
  s.cutSnapping = bool(own(v, 'cutSnapping'), d.cutSnapping);
  s.musicMuted = bool(own(v, 'musicMuted'), d.musicMuted);
  s.masterVolume = clampNum(own(v, 'masterVolume'), 0, 1, d.masterVolume);
  s.sfxVolume = clampNum(own(v, 'sfxVolume'), 0, 1, d.sfxVolume);
  s.sawVolume = clampNum(own(v, 'sawVolume'), 0, 1, d.sawVolume);
  s.uiVolume = clampNum(own(v, 'uiVolume'), 0, 1, d.uiVolume);
  s.musicVolume = clampNum(own(v, 'musicVolume'), 0, 1, d.musicVolume);
  const t = own(v, 'musicTrack');
  s.musicTrack = MUSIC_TRACKS.find((x) => x === t) ?? d.musicTrack;
  const bs = own(v, 'batterySaver');
  s.batterySaver = BATTERY_SAVER.find((x) => x === bs) ?? d.batterySaver;
  const mo = own(v, 'motion');
  s.motion = MOTION.find((x) => x === mo) ?? d.motion;
  return s;
}

/** Validate untrusted parsed JSON into a well-formed ProgressData. Never throws. */
export function sanitizeData(parsed: unknown): ProgressData {
  if (!isRecord(parsed) || own(parsed, 'version') !== 1) return emptyData();
  const known = new Set(ALL_INFO.map((l) => l.id));
  const levels: Record<string, LevelProgress> = Object.create(null);
  const rawLevels = own(parsed, 'levels');
  if (isRecord(rawLevels)) {
    for (const id of Object.keys(rawLevels)) {
      if (FORBIDDEN_KEYS.has(id) || !known.has(id)) continue;
      const lp = sanitizeLevel(rawLevels[id]);
      if (lp) levels[id] = lp;
    }
  }
  const completed = Object.keys(levels).filter((id) => levels[id].completed);
  return { version: 1, levels, settings: sanitizeSettings(own(parsed, 'settings')), meta: sanitizeMeta(own(parsed, 'meta'), completed) };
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
    if (!raw || raw.length > MAX_PAYLOAD) return emptyData();
    try {
      return sanitizeData(JSON.parse(raw));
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

  get meta(): MetaState {
    return this.data.meta;
  }

  /** Replace the meta section (callers pass a fresh object; see game/meta). */
  setMeta(meta: MetaState) {
    this.data.meta = meta;
    this.save();
  }

  /** Record that the player used a workshop tool (clears its "New" badge and coaching). */
  markToolUsed(tool: ToolId) {
    if (!this.meta.tools.includes(tool)) this.setMeta({ ...this.meta, tools: [...this.meta.tools, tool] });
  }

  /** Unlock tiers reached per side track: Round Logs (0 or 1) and Workshop Rules (by rank). */
  private trackTiers(): MetaState['seen'] {
    return { logs: LOG_INFO.length > 0 && this.isUnlocked(LOG_INFO[0].id) ? 1 : 0, workshop: workshopTiers(rankForXp(this.meta.xp)) };
  }

  /** Side tracks with unlocked content the player has not opened yet. */
  newTracks(): ('logs' | 'workshop')[] {
    const tiers = this.trackTiers();
    return (['workshop', 'logs'] as const).filter((t) => tiers[t] > this.meta.seen[t]);
  }

  /** The player opened a side track: everything unlocked so far counts as seen. */
  markTrackSeen(track: 'logs' | 'workshop') {
    if (this.newTracks().includes(track)) this.setMeta({ ...this.meta, seen: { ...this.meta.seen, [track]: this.trackTiers()[track] } });
  }

  level(id: string): LevelProgress {
    const lp = this.data.levels[id];
    return lp ? { ...emptyLevelProgress(), ...lp, underPar: lp.underPar === true } : emptyLevelProgress();
  }

  isUnlocked(id: string): boolean {
    if (DEV_UNLOCK_ALL || this.level(id).completed) return true;
    const workshop = workshopUnlocked(id, rankForXp(this.meta.xp), (l) => this.level(l).completed);
    if (workshop !== undefined) return workshop;
    const i = CAMPAIGN_INFO.findIndex((l) => l.id === id);
    if (i >= 0) return i === 0 || this.level(CAMPAIGN_INFO[i - 1].id).completed;
    const j = LOG_INFO.findIndex((l) => l.id === id);
    if (j < 0) return false;
    return j === 0 ? this.level(LOG_TRACK.unlockAfter).completed : this.level(LOG_INFO[j - 1].id).completed;
  }

  /** Total number of levels across all tracks (for stats). */
  get levelCount(): number {
    return ALL_INFO.length;
  }

  /** First unlocked level that isn't completed, or the last level. */
  nextPlayable(): string {
    for (const l of CAMPAIGN_INFO) if (this.isUnlocked(l.id) && !this.level(l.id).completed) return l.id;
    return CAMPAIGN_INFO[CAMPAIGN_INFO.length - 1].id;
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
