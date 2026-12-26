/**
 * Procedurally synthesised sound effects (Web Audio). No audio files, no licensing issues,
 * nothing to download. Fails silently when audio is unavailable.
 */
export type SoundName =
  | 'cut' | 'place' | 'snap' | 'fit' | 'solve' | 'button' | 'tick' | 'reject' | 'pickup'
  // Contract for the juice/meta/modes/mechanics features (implemented by the audio pass):
  | 'perfect' // perfect cut; `step` = combo count → rising pitch
  | 'star' // a star landing on the completion sheet; `step` = 0..2
  | 'coin' // wood chips counted
  | 'streak' | 'achievement' | 'rankup'
  | 'countdown' // timer warning tick
  | 'fail' // time ran out
  | 'jigsaw' | 'chisel' | 'glue';

export interface PlayOptions {
  /** Pitch/variation step (combo count, star index…). */
  step?: number;
}

/** Until the audio pass lands, new sounds fall back to the nearest existing one. */
const FALLBACK: Partial<Record<SoundName, SoundName>> = {
  perfect: 'fit', star: 'snap', coin: 'tick', streak: 'fit', achievement: 'solve', rankup: 'solve',
  countdown: 'tick', fail: 'reject', jigsaw: 'cut', chisel: 'cut', glue: 'place',
};

import { hasOfflineAudio, hasWorker } from '../platform/support';

type Ctx = AudioContext;

export type Bus = 'master' | 'sfx' | 'saw' | 'ui' | 'music';
export interface Volumes {
  master: number;
  sfx: number;
  saw: number;
  ui: number;
  /** Background music loop. 0 = off (the loop is stopped and released). */
  music: number;
}

export type MusicTrack = 'sawdust' | 'dusk';

/** Worker synthesis; rejects if construction throws, the worker errors, or it stays silent for 4 s. */
function synthInWorker(sampleRate: number, track: MusicTrack): Promise<import('./music').DrySignal> {
  return new Promise((resolve, reject) => {
    let w: Worker | null = null;
    const done = (fn: () => void) => {
      clearTimeout(timer);
      try {
        w?.terminate();
      } catch {
        /* ignore */
      }
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new Error('music worker timeout'))), 4000);
    try {
      w = new Worker(new URL('./musicWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => done(() => resolve(e.data));
      w.onerror = (e) => done(() => reject(e));
      w.onmessageerror = (e) => done(() => reject(e));
      w.postMessage({ sampleRate, track });
    } catch (e) {
      done(() => reject(e));
    }
  });
}

/** Synthesise in a Web Worker (keeps taps/frames smooth), add reverb on the audio thread. */
const MUSIC_RATE = 22050;

async function renderTrack(sampleRate: number, track: MusicTrack): Promise<AudioBuffer> {
  const music = await import('./music');
  let dry: import('./music').DrySignal | undefined;
  if (hasWorker()) {
    try {
      dry = await synthInWorker(sampleRate, track);
    } catch {
      dry = undefined; // fall back to the main thread
    }
  }
  return music.renderMusicLoop(sampleRate, track, dry);
}

const UI_SOUNDS: ReadonlySet<SoundName> = new Set<SoundName>(['button', 'tick']);

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private buses: { sfx: GainNode; saw: GainNode; ui: GainNode; music: GainNode } | null = null;
  private vol: Volumes = { master: 0.8, sfx: 0.9, saw: 0.7, ui: 0.6, music: 0.4 };
  /** Music: the loop is rendered once (lazy, code-split) and played with a native loop — no per-note scheduling. */
  private musicBuffers = new Map<MusicTrack, Promise<AudioBuffer | null>>();
  private track: MusicTrack = 'sawdust';
  private musicSrc: AudioBufferSourceNode | null = null;
  private musicWanted = false;
  private lastPreview = 0;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private saw: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode } | null = null;

  /** Set bus levels (0..1). Applied with a short ramp; remembered until the context exists. */
  setVolumes(v: Partial<Volumes>) {
    this.vol = { ...this.vol, ...v };
    this.applyVolumes(true);
    this.syncMusic();
  }

  private applyVolumes(ramp: boolean) {
    if (!this.ctx || !this.master || !this.buses) return;
    const t = this.ctx.currentTime;
    const set = (n: GainNode, val: number) => {
      const v = Math.min(1, Math.max(0, val));
      if (ramp) n.gain.setTargetAtTime(v, t, 0.02);
      else n.gain.value = v;
    };
    set(this.master, this.vol.master);
    set(this.buses.sfx, this.vol.sfx);
    set(this.buses.saw, this.vol.saw);
    set(this.buses.ui, this.vol.ui);
    if (this.musicSrc) set(this.buses.music, this.vol.music);
  }

  /** Short representative sound so volume sliders give feedback. Throttled. */
  preview(bus: Bus) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPreview < 120) return;
    this.lastPreview = now;
    this.unlock();
    const r = this.ready();
    if (!r || !this.buses) return;
    const t = r.ctx.currentTime + 0.005;
    if (bus === 'saw') {
      this.noiseBurst(r.ctx, this.buses.saw, t, 0.16, 1900, 1.2, 0.3);
      this.noiseBurst(r.ctx, this.buses.saw, t + 0.08, 0.16, 2400, 1.2, 0.25);
    } else if (bus !== 'music') this.play(bus === 'ui' ? 'button' : 'place');
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.sawStop();
    this.syncMusic();
  }

  /** Must be called from a user gesture at least once (autoplay policies). */
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AC: typeof AudioContext | undefined =
          globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        const mk = () => {
          const g = this.ctx!.createGain();
          g.connect(this.master!);
          return g;
        };
        this.buses = { sfx: mk(), saw: mk(), ui: mk(), music: mk() };
        this.buses.music.gain.value = 0;
        this.applyVolumes(false);
        const len = this.ctx.sampleRate * 1.5;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      this.resume(true);
      this.syncMusic();
    } catch {
      this.ctx = null;
    }
  }

  /** Switch the generated track; restarts the loop (each track renders once, then is cached). */
  setMusicTrack(track: MusicTrack) {
    if (track === this.track) return;
    this.track = track;
    if (this.musicSrc) {
      this.stopMusic();
      if (this.musicWanted) void this.startMusic();
    }
  }

  /** Start or stop the music loop to match enabled/volume. Safe to call often. */
  private syncMusic() {
    const want = this.enabled && this.vol.music > 0.001 && !!this.ctx && !!this.buses && hasOfflineAudio();
    if (want === this.musicWanted) return;
    this.musicWanted = want;
    if (want) void this.startMusic();
    else this.stopMusic();
  }

  private async startMusic() {
    const ctx = this.ctx;
    const bus = this.buses?.music;
    if (!ctx || !bus) return;
    const track = this.track;
    let pending = this.musicBuffers.get(track);
    if (!pending) {
      // The tracks are lowpassed below ~5.5 kHz, so 22.05 kHz loses nothing audible and halves the
      // loop's memory (~10 MB instead of ~20 MB) and the synthesis time. The browser resamples on play.
      // Falls back to the context rate if a browser rejects the lower rate.
      pending = renderTrack(MUSIC_RATE, track)
        .catch(() => renderTrack(ctx.sampleRate, track))
        .catch(() => null);
      this.musicBuffers.set(track, pending);
    }
    const buffer = await pending;
    if (!buffer || !this.musicWanted || this.musicSrc || this.ctx !== ctx || this.track !== track) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(bus);
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(0, t);
    bus.gain.setTargetAtTime(Math.min(1, this.vol.music), t, 0.8); // gentle fade-in
    src.start(t + 0.02);
    this.musicSrc = src;
  }

  private stopMusic() {
    const src = this.musicSrc;
    const ctx = this.ctx;
    const bus = this.buses?.music;
    this.musicSrc = null;
    if (!src || !ctx || !bus) return;
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, 0.15);
    try {
      src.stop(t + 0.8);
    } catch {
      /* already stopped */
    }
    src.onended = () => src.disconnect();
  }

  suspend() {
    this.sawStop();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  /** Resume a suspended context. iOS also reports 'interrupted' (calls, Siri, mute-switch toggles). */
  resume(fromGesture = false) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const st = ctx.state as string;
    if (st === 'suspended' || st === 'interrupted' || (fromGesture && st !== 'running' && st !== 'closed')) {
      try {
        void ctx.resume().catch(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  private ready(bus: 'sfx' | 'saw' | 'ui' = 'sfx'): { ctx: Ctx; out: GainNode } | null {
    if (!this.enabled || !this.ctx || !this.buses || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.buses[bus] };
  }

  private noiseBurst(ctx: Ctx, out: AudioNode, t: number, dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass') {
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1);
    src.stop(t + dur + 0.02);
  }

  private tone(ctx: Ctx, out: AudioNode, t: number, freq: number, dur: number, vol: number, type: OscillatorType = 'sine', endFreq?: number) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Wooden "marimba" note: fundamental + soft overtone, fast decay. */
  private woodNote(ctx: Ctx, out: AudioNode, t: number, freq: number, vol: number) {
    this.tone(ctx, out, t, freq, 0.5, vol, 'sine');
    this.tone(ctx, out, t, freq * 4, 0.12, vol * 0.25, 'sine');
  }

  /** Music intensity 0..1 (e.g. how much of the outline is filled). Contract — layered music uses it. */
  setMusicIntensity(_v: number) {}

  play(name: SoundName, _opts: PlayOptions = {}) {
    const fb = FALLBACK[name];
    if (fb) name = fb;
    const r = this.ready(UI_SOUNDS.has(name) ? 'ui' : 'sfx');
    if (!r) return;
    const { ctx, out } = r;
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case 'cut':
        this.noiseBurst(ctx, out, t, 0.18, 2600, 0.8, 0.5);
        this.tone(ctx, out, t, 140, 0.18, 0.35, 'triangle', 70);
        this.noiseBurst(ctx, out, t + 0.03, 0.12, 900, 1.5, 0.25);
        break;
      case 'place':
        this.tone(ctx, out, t, 210, 0.09, 0.35, 'sine', 160);
        this.noiseBurst(ctx, out, t, 0.04, 1800, 2, 0.18);
        break;
      case 'pickup':
        this.noiseBurst(ctx, out, t, 0.05, 3200, 3, 0.08);
        break;
      case 'snap':
        this.tone(ctx, out, t, 420, 0.06, 0.3, 'triangle', 300);
        this.noiseBurst(ctx, out, t, 0.03, 4000, 3, 0.2);
        break;
      case 'fit':
        this.woodNote(ctx, out, t, 659.25, 0.22);
        this.woodNote(ctx, out, t + 0.07, 987.77, 0.16);
        break;
      case 'solve':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.woodNote(ctx, out, t + i * 0.09, f, 0.25));
        this.woodNote(ctx, out, t + 0.42, 1318.5, 0.14);
        break;
      case 'button':
        this.noiseBurst(ctx, out, t, 0.025, 5000, 4, 0.1);
        this.tone(ctx, out, t, 900, 0.03, 0.06, 'sine');
        break;
      case 'tick':
        this.noiseBurst(ctx, out, t, 0.02, 6000, 6, 0.12);
        break;
      case 'reject':
        this.tone(ctx, out, t, 180, 0.12, 0.18, 'triangle', 150);
        this.tone(ctx, out, t + 0.09, 150, 0.14, 0.15, 'triangle', 120);
        break;
    }
  }

  /** Continuous saw rasp while dragging. `intensity` 0..1 follows pointer speed. */
  sawStart() {
    const r = this.ready('saw');
    if (!r || this.saw || !this.noise) return;
    const { ctx, out } = r;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // Tremolo gives the back-and-forth "rasp".
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.5;
    const trem = ctx.createGain();
    trem.gain.value = 0.5;
    lfo.connect(lfoGain).connect(trem.gain);
    src.connect(filter).connect(trem).connect(gain).connect(out);
    src.start();
    lfo.start();
    this.saw = { src, filter, gain, lfo };
  }

  sawUpdate(intensity: number, overWood: boolean) {
    if (!this.saw || !this.ctx) return;
    const t = this.ctx.currentTime;
    const v = overWood ? Math.min(0.32, 0.06 + intensity * 0.3) : 0.02;
    this.saw.gain.gain.setTargetAtTime(v, t, 0.04);
    this.saw.filter.frequency.setTargetAtTime(1400 + intensity * 1800, t, 0.05);
    this.saw.lfo.frequency.setTargetAtTime(8 + intensity * 10, t, 0.05);
  }

  sawStop() {
    if (!this.saw || !this.ctx) {
      this.saw = null;
      return;
    }
    const { src, gain, lfo } = this.saw;
    const t = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.03);
    src.stop(t + 0.15);
    lfo.stop(t + 0.15);
    this.saw = null;
  }
}

export const audio = new AudioManager();
