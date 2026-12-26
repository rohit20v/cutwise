import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'cutwise.a11y.colorSafe';

function fakeStorage() {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  });
  return m;
}

async function fresh() {
  vi.resetModules();
  return import('../../src/game/a11y/colorSafe');
}

describe('colour-safe setting', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = fakeStorage();
  });

  it('is off by default', async () => {
    expect((await fresh()).getColorSafe()).toBe(false);
  });

  it.each(['junk', '"1"', 'true', '2', '-1', '{"a":1}', '[1]', 'null', '1'.repeat(50)])('treats %s as off', async (raw) => {
    store.set(KEY, raw);
    expect((await fresh()).getColorSafe()).toBe(false);
  });

  it('persists and notifies subscribers', async () => {
    const m = await fresh();
    const seen: boolean[] = [];
    const off = m.subscribeColorSafe((v) => seen.push(v));
    m.setColorSafe(true);
    expect(store.get(KEY)).toBe('1');
    expect(m.getColorSafe()).toBe(true);
    expect((await fresh()).getColorSafe()).toBe(true); // survives a reload
    m.setColorSafe(false);
    expect(store.get(KEY)).toBe('0');
    off();
    m.setColorSafe(true);
    expect(seen).toEqual([true, false]);
  });

  it('works when storage is unavailable', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const m = await fresh();
    expect(m.getColorSafe()).toBe(false);
    m.setColorSafe(true);
    expect(m.getColorSafe()).toBe(true);
  });
});
