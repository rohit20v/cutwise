import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/levelRegistry';
import { DEFAULT_SETTINGS, MemoryStore, ProgressManager } from '../../src/game/progression/ProgressManager';

const KEY = 'cutwise.progress.v1';
const id = LEVELS[0].id;

function load(payload: string) {
  const store = new MemoryStore();
  store.set(KEY, payload);
  return new ProgressManager(store);
}
const good = { completed: true, stars: 2, bestCuts: 3, bestScore: 500, bestWastePct: 0.1, plays: 2, underPar: true };

describe('ProgressManager load hardening', () => {
  it('keeps valid data', () => {
    const pm = load(JSON.stringify({ version: 1, levels: { [id]: good }, settings: { musicTrack: 'dusk', musicVolume: 0.2 } }));
    expect(pm.level(id)).toEqual(good);
    expect(pm.settings.musicTrack).toBe('dusk');
    expect(pm.settings.musicVolume).toBe(0.2);
  });

  it('falls back to defaults on corrupt / wrong-shape input without throwing', () => {
    for (const raw of ['{not json', 'null', '42', '"x"', '[]', '{"version":2}', '{"version":1,"levels":[]}']) {
      const pm = load(raw);
      expect(pm.settings).toEqual(DEFAULT_SETTINGS);
      expect(pm.completedCount()).toBe(0);
    }
  });

  it('drops unknown level ids and unknown keys', () => {
    const pm = load(JSON.stringify({ version: 1, levels: { nope: good, [id]: { ...good, evil: 1 } }, settings: { hack: true } }));
    expect(Object.keys(pm.getData().levels)).toEqual([id]);
    expect(pm.getData().levels[id]).not.toHaveProperty('evil');
    expect(pm.settings).not.toHaveProperty('hack');
  });

  it('clamps and coerces numbers and booleans', () => {
    const pm = load(
      JSON.stringify({
        version: 1,
        levels: { [id]: { completed: 1, stars: 99, bestCuts: -5, bestScore: -10, bestWastePct: 7, plays: 'x', underPar: 'yes' } },
        settings: { masterVolume: 5, sfxVolume: -1, sawVolume: 'loud', uiVolume: null, musicVolume: 1e999, sound: 0, haptics: 'no' },
      }),
    );
    const l = pm.level(id);
    expect(l).toMatchObject({ completed: true, stars: 3, bestCuts: 0, bestScore: 0, bestWastePct: 1, plays: 0, underPar: false });
    expect(pm.settings.masterVolume).toBe(1);
    expect(pm.settings.sfxVolume).toBe(0);
    expect(pm.settings.sawVolume).toBe(DEFAULT_SETTINGS.sawVolume);
    expect(pm.settings.uiVolume).toBe(DEFAULT_SETTINGS.uiVolume);
    expect(pm.settings.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
    expect(pm.settings.sound).toBe(false);
    expect(pm.settings.haptics).toBe(true);
  });

  it('rounds stars to an integer in 0..3', () => {
    expect(load(JSON.stringify({ version: 1, levels: { [id]: { ...good, stars: 1.6 } } })).level(id).stars).toBe(2);
    expect(load(JSON.stringify({ version: 1, levels: { [id]: { ...good, stars: -4 } } })).level(id).stars).toBe(0);
  });

  it('rejects unknown music tracks', () => {
    expect(load(JSON.stringify({ version: 1, levels: {}, settings: { musicTrack: '../../x' } })).settings.musicTrack).toBe(
      DEFAULT_SETTINGS.musicTrack,
    );
  });

  it('ignores prototype-pollution payloads', () => {
    const raw = `{"version":1,"levels":{"__proto__":{"completed":true,"polluted":1},"constructor":{"stars":3},"prototype":{}},"settings":{"__proto__":{"sound":false,"polluted":1},"constructor":{"prototype":{"polluted":1}}}}`;
    const pm = load(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(pm.getData().levels)).toEqual([]);
    expect(pm.settings).toEqual(DEFAULT_SETTINGS);
    expect(pm.completedCount()).toBe(0);
  });

  it('ignores payloads over 256 KB', () => {
    const big = JSON.stringify({ version: 1, levels: { [id]: good }, pad: 'x'.repeat(256 * 1024) });
    expect(big.length).toBeGreaterThan(256 * 1024);
    expect(load(big).completedCount()).toBe(0);
  });

  it('null bestCuts / bestWastePct stay null', () => {
    const l = load(JSON.stringify({ version: 1, levels: { [id]: { ...good, bestCuts: null, bestWastePct: null } } })).level(id);
    expect(l.bestCuts).toBeNull();
    expect(l.bestWastePct).toBeNull();
  });
});
