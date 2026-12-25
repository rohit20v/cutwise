/**
 * Tiny feature-detect helpers. Every function takes an optional global object so it can be
 * unit-tested with stubs; in the app they read `globalThis`. None of them throw.
 */
type G = Record<string, unknown>;
const g = (o?: unknown): G => (o ?? globalThis) as G;

export function hasWebAudio(scope?: unknown): boolean {
  const s = g(scope);
  return typeof s.AudioContext === 'function' || typeof s.webkitAudioContext === 'function';
}

export function hasOfflineAudio(scope?: unknown): boolean {
  const s = g(scope);
  return typeof s.OfflineAudioContext === 'function' || typeof s.webkitOfflineAudioContext === 'function';
}

export function hasPointerEvents(scope?: unknown): boolean {
  return typeof g(scope).PointerEvent === 'function';
}

export function hasVibrate(scope?: unknown): boolean {
  const nav = g(scope).navigator as { vibrate?: unknown } | undefined;
  return typeof nav?.vibrate === 'function';
}

/** Module workers (Safari 15+, Chrome 80+, Firefox 114+). Construction may still throw; callers must catch. */
export function hasWorker(scope?: unknown): boolean {
  return typeof g(scope).Worker === 'function';
}
export const hasModuleWorker = hasWorker;

/** Can we create a WebGL context at all? (Result is cached for the real global.) */
export function hasWebGL(doc?: { createElement(tag: string): unknown }): boolean {
  try {
    const d = doc ?? (typeof document !== 'undefined' ? document : undefined);
    if (!d) return false;
    const c = d.createElement('canvas') as { getContext?: (id: string, o?: unknown) => unknown };
    if (typeof c.getContext !== 'function') return false;
    return !!(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

/** Render-resolution cap: 2 on low-memory devices (deviceMemory <= 4), 2.5 otherwise. */
export function maxResolution(scope?: unknown): number {
  const nav = g(scope).navigator as { deviceMemory?: number } | undefined;
  const mem = nav?.deviceMemory;
  return typeof mem === 'number' && mem <= 4 ? 2 : 2.5;
}

export function pickResolution(dpr: number | undefined, scope?: unknown): number {
  return Math.min(dpr || 1, maxResolution(scope));
}

/** Create an AudioBuffer without relying on the `new AudioBuffer()` constructor (Safari < 14.1). */
export function makeAudioBuffer(
  ctx: { createBuffer(c: number, l: number, sr: number): AudioBuffer },
  channels: Float32Array[],
  sampleRate: number,
): AudioBuffer {
  const length = channels[0].length;
  let buf: AudioBuffer;
  const Ctor = (globalThis as unknown as { AudioBuffer?: new (o: object) => AudioBuffer }).AudioBuffer;
  try {
    if (!Ctor) throw new Error('no ctor');
    buf = new Ctor({ numberOfChannels: channels.length, length, sampleRate });
  } catch {
    buf = ctx.createBuffer(channels.length, length, sampleRate);
  }
  channels.forEach((d, ch) => {
    if (typeof buf.copyToChannel === 'function') buf.copyToChannel(d as Float32Array<ArrayBuffer>, ch);
    else buf.getChannelData(ch).set(d);
  });
  return buf;
}

/** Resolve an OfflineAudioContext render for both the promise and legacy event forms. */
export function renderOffline(ctx: OfflineAudioContext): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const r = ctx.startRendering() as Promise<AudioBuffer> | undefined;
      if (r && typeof r.then === 'function') r.then(resolve, reject);
      else {
        ctx.oncomplete = (e: OfflineAudioCompletionEvent) => resolve(e.renderedBuffer);
      }
    } catch (e) {
      reject(e);
    }
  });
}
