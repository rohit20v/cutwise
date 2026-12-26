import { describe, expect, it } from 'vitest';
import {
  hasOfflineAudio,
  hasPointerEvents,
  hasVibrate,
  hasWebAudio,
  hasWebGL,
  hasWorker,
  makeAudioBuffer,
  maxResolution,
  pickResolution,
  renderOffline,
} from '../../src/game/platform/support';

const fn = () => {};

describe('feature detection', () => {
  it('detects prefixed and unprefixed audio', () => {
    expect(hasWebAudio({})).toBe(false);
    expect(hasWebAudio({ AudioContext: fn })).toBe(true);
    expect(hasWebAudio({ webkitAudioContext: fn })).toBe(true);
    expect(hasOfflineAudio({ webkitOfflineAudioContext: fn })).toBe(true);
    expect(hasOfflineAudio({})).toBe(false);
  });
  it('detects pointer events, vibrate and workers', () => {
    expect(hasPointerEvents({ PointerEvent: fn })).toBe(true);
    expect(hasPointerEvents({})).toBe(false);
    expect(hasVibrate({ navigator: {} })).toBe(false);
    expect(hasVibrate({ navigator: { vibrate: fn } })).toBe(true);
    expect(hasVibrate({})).toBe(false);
    expect(hasWorker({ Worker: fn })).toBe(true);
    expect(hasWorker({})).toBe(false);
  });
  it('detects webgl, tolerating failures', () => {
    const doc = (ctx: unknown) => ({ createElement: () => ({ getContext: () => ctx }) });
    expect(hasWebGL(doc({}))).toBe(true);
    expect(hasWebGL(doc(null))).toBe(false);
    expect(hasWebGL({ createElement: () => { throw new Error('x'); } })).toBe(false);
  });
  it('caps resolution by device memory', () => {
    expect(maxResolution({ navigator: { deviceMemory: 2 } })).toBe(2);
    expect(maxResolution({ navigator: { deviceMemory: 8 } })).toBe(2.5);
    expect(maxResolution({ navigator: {} })).toBe(2.5);
    expect(pickResolution(3, { navigator: { deviceMemory: 4 } })).toBe(2);
    expect(pickResolution(1.5, { navigator: {} })).toBe(1.5);
    expect(pickResolution(undefined, {})).toBe(1);
  });
});

describe('audio shims', () => {
  it('falls back to createBuffer and getChannelData when AudioBuffer ctor / copyToChannel are missing', () => {
    const store = [new Float32Array(3), new Float32Array(3)];
    const buf = { getChannelData: (c: number) => store[c] } as unknown as AudioBuffer;
    const ctx = { createBuffer: () => buf };
    const out = makeAudioBuffer(ctx, [Float32Array.of(1, 2, 3), Float32Array.of(4, 5, 6)], 44100);
    expect(out).toBe(buf);
    expect(Array.from(store[1])).toEqual([4, 5, 6]);
  });
  it('renderOffline supports promise and legacy event forms', async () => {
    const b = {} as AudioBuffer;
    expect(await renderOffline({ startRendering: () => Promise.resolve(b) } as unknown as OfflineAudioContext)).toBe(b);
    const legacy: { oncomplete?: (e: unknown) => void; startRendering: () => undefined } = {
      startRendering() {
        setTimeout(() => legacy.oncomplete?.({ renderedBuffer: b }), 0);
        return undefined;
      },
    };
    expect(await renderOffline(legacy as unknown as OfflineAudioContext)).toBe(b);
  });
});
