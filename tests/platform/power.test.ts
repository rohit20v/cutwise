import { afterEach, describe, expect, it, vi } from 'vitest';
import { batteryIsLow, lowPower, setBatterySaver, startPowerDetection, subscribePower } from '../../src/game/platform/power';
import { woodHaptic } from '../../src/game/platform/haptics';
import { WOOD_MATERIALS } from '../../src/game/audio/woodSound';
import { progress } from '../../src/game/progression/ProgressManager';
import { closeCalls } from '../../src/app/components/closeCall';
import type { LevelResult } from '../../src/game/engine/scoring';

class Battery extends EventTarget {
  level: number;
  charging: boolean;
  constructor(level: number, charging: boolean) {
    super();
    this.level = level;
    this.charging = charging;
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  setBatterySaver('auto');
  vi.unstubAllGlobals();
});

describe('battery saver', () => {
  it('batteryIsLow: ≤ 20 % and not charging', () => {
    expect(batteryIsLow({ level: 0.2, charging: false })).toBe(true);
    expect(batteryIsLow({ level: 0.21, charging: false })).toBe(false);
    expect(batteryIsLow({ level: 0.05, charging: true })).toBe(false);
  });

  it('On / Off override the device; Auto follows it, via events', async () => {
    const b = new Battery(0.5, false);
    vi.stubGlobal('navigator', { getBattery: () => Promise.resolve(b) });
    const seen: boolean[] = [];
    const unsub = subscribePower(() => seen.push(lowPower()));
    const stop = startPowerDetection();
    await flush();
    expect(lowPower()).toBe(false);
    b.level = 0.15;
    b.dispatchEvent(new Event('levelchange'));
    expect(lowPower()).toBe(true);
    b.charging = true;
    b.dispatchEvent(new Event('chargingchange'));
    expect(lowPower()).toBe(false);
    setBatterySaver('on');
    expect(lowPower()).toBe(true);
    b.level = 0.1;
    b.charging = false;
    b.dispatchEvent(new Event('levelchange'));
    setBatterySaver('off');
    expect(lowPower()).toBe(false);
    setBatterySaver('auto');
    expect(lowPower()).toBe(true);
    stop();
    expect(lowPower()).toBe(false);
    b.level = 0.01;
    b.dispatchEvent(new Event('levelchange'));
    expect(lowPower()).toBe(false); // listeners removed
    expect(seen.length).toBeGreaterThan(3);
    unsub();
  });

  it('Save-Data turns Auto on; a rejecting getBattery never throws', async () => {
    const conn = Object.assign(new EventTarget(), { saveData: true });
    vi.stubGlobal('navigator', { connection: conn, getBattery: () => Promise.reject(new Error('blocked')) });
    const stop = startPowerDetection();
    await flush();
    expect(lowPower()).toBe(true);
    conn.saveData = false;
    conn.dispatchEvent(new Event('change'));
    expect(lowPower()).toBe(false);
    stop();
  });

  it('stopping before getBattery resolves attaches nothing', async () => {
    const b = new Battery(0.05, false);
    vi.stubGlobal('navigator', { getBattery: () => Promise.resolve(b) });
    startPowerDetection()();
    await flush();
    expect(lowPower()).toBe(false);
  });

  it('the setting is sanitized and defaults to auto', () => {
    expect(progress.getData().settings.batterySaver).toBe('auto');
    progress.updateSettings({ batterySaver: 'on' });
    expect(progress.getData().settings.batterySaver).toBe('on');
    progress.updateSettings({ batterySaver: 'auto' });
  });
});

describe('wood haptics', () => {
  it('every material has a distinct cut signature; unknown gets the default', () => {
    const sigs = new Set([...WOOD_MATERIALS, 'unknown'].map((m) => JSON.stringify(woodHaptic('cut', m).vibrate)));
    expect(sigs.size).toBe(WOOD_MATERIALS.length + 1);
    expect(woodHaptic('cut', null)).toBe(woodHaptic('cut', 'unobtainium'));
    expect(woodHaptic('cut', 'toString')).toBe(woodHaptic('cut', undefined));
  });
  it('walnut is a deep double, pine a soft buzz, log the heaviest single', () => {
    expect(Array.isArray(woodHaptic('cut', 'walnut').vibrate) && (woodHaptic('cut', 'walnut').vibrate as number[]).length).toBe(3);
    expect((woodHaptic('cut', 'pine').vibrate as number[]).length).toBe(5);
    expect(woodHaptic('cut', 'log').vibrate).toBeGreaterThan(woodHaptic('cut', 'oak').vibrate as number);
  });
});

describe('close calls', () => {
  const r = (o: Partial<LevelResult>) => ({ cuts: 3, parCuts: 3, wasteArea: 0, ...o }) as LevelResult;
  const labels = (...a: Parameters<typeof closeCalls>) => closeCalls(...a).map((c) => c.label);
  it('triggers: ≤ 3 s left, boss at par — never zero waste on its own', () => {
    expect(labels(r({}), false)).toEqual([]);
    expect(labels(r({}), false, 2.4)).toEqual(['3 s left']);
    expect(labels(r({}), false, 3.5)).toEqual([]);
    expect(labels(r({}), false, 0)).toEqual([]);
    expect(labels(r({}), true)).toEqual(['Boss at par']);
    expect(labels(r({ cuts: 2 }), true)).toEqual([]);
    expect(labels(r({}), true, 1)).toHaveLength(2);
  });
  it('the detail line matches the reason', () => {
    expect(closeCalls(r({}), false, 2)[0].detail).toBe('Beat the clock by a whisker');
    expect(closeCalls(r({}), true)[0].detail).toBe('Not a cut to spare');
  });
});

