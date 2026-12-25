import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { DEFAULT_SETTINGS, MemoryStore, ProgressManager } from '../../src/game/progression/ProgressManager';
import type { LevelResult } from '../../src/game/engine/scoring';

const KEY = 'cutwise.progress.v1';
const result = { stars: 3, cuts: 2, score: 900, wastePct: 0.05 } as unknown as LevelResult;

describe('ProgressManager', () => {
  it('defaults include volume fields', () => {
    const s = new ProgressManager(new MemoryStore()).settings;
    expect(s).toMatchObject({ sound: true, masterVolume: 0.8, sfxVolume: 0.9, sawVolume: 0.7, uiVolume: 0.6 });
  });

  it('merges defaults into old saved data', () => {
    const store = new MemoryStore();
    store.set(KEY, JSON.stringify({ version: 1, levels: {}, settings: { sound: false, haptics: true, cutSnapping: false } }));
    const s = new ProgressManager(store).settings;
    expect(s.sound).toBe(false);
    expect(s.cutSnapping).toBe(false);
    expect(s.masterVolume).toBe(DEFAULT_SETTINGS.masterVolume);
    expect(s.uiVolume).toBe(DEFAULT_SETTINGS.uiVolume);
    expect(s.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
    expect(DEFAULT_SETTINGS.musicVolume).toBeGreaterThan(0);
  });

  it('updateSettings applies immediately and persists (debounced, flushable)', () => {
    const store = new MemoryStore();
    const pm = new ProgressManager(store);
    pm.updateSettings({ sawVolume: 0.25 });
    expect(pm.settings.sawVolume).toBe(0.25);
    // Slider drags don't hammer storage: nothing written until the debounce/flush.
    expect(store.get('cutwise.progress.v1')).toBeNull();
    pm.flush();
    expect(new ProgressManager(store).settings.sawVolume).toBe(0.25);
  });

  it('flushPending never overwrites storage when nothing is pending', () => {
    const store = new MemoryStore();
    const pm = new ProgressManager(store);
    store.set('cutwise.progress.v1', JSON.stringify({ version: 1, levels: { x: { completed: true } }, settings: {} }));
    pm.flushPending();
    expect(JSON.parse(store.get('cutwise.progress.v1')!).levels.x.completed).toBe(true);
  });

  it('results are persisted immediately', () => {
    const store = new MemoryStore();
    new ProgressManager(store).recordResult(LEVELS[0].id, result);
    expect(new ProgressManager(store).level(LEVELS[0].id).completed).toBe(true);
  });

  it('resetProgress keeps settings but clears levels', () => {
    const pm = new ProgressManager(new MemoryStore());
    pm.updateSettings({ masterVolume: 0.3 });
    pm.recordResult(LEVELS[0].id, result);
    pm.resetProgress();
    expect(pm.settings.masterVolume).toBe(0.3);
    expect(pm.completedCount()).toBe(0);
  });

  it('unlocks level 2 only after level 1 is completed', () => {
    const pm = new ProgressManager(new MemoryStore());
    expect(pm.isUnlocked(LEVELS[0].id)).toBe(true);
    expect(pm.isUnlocked(LEVELS[1].id)).toBe(false);
    pm.recordResult(LEVELS[0].id, result);
    expect(pm.isUnlocked(LEVELS[1].id)).toBe(true);
  });
});
