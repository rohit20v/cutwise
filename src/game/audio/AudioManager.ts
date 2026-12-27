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
  | 'slowmo' // the solving moment in slow motion: a falling, darkening whoosh
  | 'ovation' // close call: a soft crowd "ooh" swell, then a wooden stamp thump
  | 'countdown' // timer warning tick
  | 'fail' // time ran out
  | 'jigsaw' | 'chisel' | 'glue';

export interface PlayOptions {
  /** Pitch/variation step (combo count, star index…). */
  step?: number;
}

const PENTATONIC = [0, 2, 4, 7, 9];
const MAX_STEP = 8;
const STAR_NOTES = [659.25, 783.99, 1046.5];

/** Pitch (Hz) of the `step`-th note of a C-major pentatonic climb from C5, capped after `MAX_STEP` steps. */
export function pentatonicFreq(step = 0): number {
  const i = Math.min(MAX_STEP, Math.max(0, Math.floor(step) || 0));
  return 523.25 * Math.pow(2, (12 * Math.floor(i / 5) + PENTATONIC[i % 5]) / 12);
}

/** Lead-stem level at intensity 0 (the tune is always faintly there) and the music-bus duck depth (−5 dB). */
const LEAD_MIN = 0.25;
const DUCK = 0.56;

import { BEAT_WINDOW_MS, onBeat as isOnBeat } from '../rhythm';
import { hasWorker } from '../platform/support';
import { woodSound, type WoodSound } from './woodSound';

type Ctx = AudioContext;
type Stems = import('./music').MusicStems;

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

/** A render that takes longer than this is abandoned (no main-thread fallback: that would freeze the game). */
const WORKER_MS = 30_000;
class WorkerTimeout extends Error {}

/** Render a track's channels in a Web Worker; the page only wraps them in AudioBuffers. */
function renderInWorker(sampleRate: number, track: MusicTrack): Promise<Float32Array[]> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./musicWorker.ts', import.meta.url), { type: 'module' });
    const done = (fn: () => void) => {
      clearTimeout(timer);
      w.terminate();
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new WorkerTimeout('music worker timeout'))), WORKER_MS);
    const fail = (e: Event) => done(() => reject(e));
    w.onmessage = (e: MessageEvent<Float32Array[]>) => done(() => resolve(e.data));
    w.onerror = fail;
    w.onmessageerror = fail;
    w.postMessage({ sampleRate, track });
  });
}

/** The tracks are lowpassed below ~5.5 kHz, so 22.05 kHz loses nothing audible and halves memory and synthesis time. */
const MUSIC_RATE = 22050;

/**
 * Worker renders at MUSIC_RATE, started early (`prewarmMusic`, before the first tap) and shared with the
 * first play. Rendering needs no AudioContext, so the loop can be ready the moment the browser allows sound.
 */
const prerendered = new Map<MusicTrack, Promise<Float32Array[]>>();
function prerender(track: MusicTrack): Promise<Float32Array[]> {
  let p = prerendered.get(track);
  if (!p) {
    p = renderInWorker(MUSIC_RATE, track);
    prerendered.set(track, p);
    p.catch(() => prerendered.delete(track)); // a failed render may be retried on demand
  }
  return p;
}

async function renderTrack(ctx: BaseAudioContext, sampleRate: number, track: MusicTrack): Promise<Stems> {
  const music = await import('./music');
  let chans: Float32Array[] | null = null;
  if (hasWorker()) {
    try {
      chans = await (sampleRate === MUSIC_RATE ? prerender(track) : renderInWorker(sampleRate, track));
    } catch (e) {
      if (e instanceof WorkerTimeout) throw e; // slow device: skip music rather than freeze the page
    }
  }
  return music.toStems(ctx, chans ?? music.renderChannels(sampleRate, track), sampleRate);
}

/**
 * iOS routes Web Audio through the "ambient" session, which the ring/silent switch mutes, so on a
 * silenced iPhone the game is completely quiet. Ask for the media ("playback") session instead:
 * Safari 17+ exposes `navigator.audioSession`; older iOS needs a looping silent <audio> element,
 * started from a gesture, to move the page onto the media session. Called from `unlock()` only.
 */
let silentEl: HTMLAudioElement | null = null;
function preferMediaSession() {
  try {
    const nav = globalThis.navigator as (Navigator & { audioSession?: { type: string } }) | undefined;
    if (!nav) return;
    if (nav.audioSession) {
      if (nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
      return;
    }
    const iOS = /iP(hone|ad|od)/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
    if (!iOS || typeof Audio !== 'function') return;
    if (!silentEl) {
      // 0.1 s of 8 kHz 8-bit mono silence: a 44-byte WAV header + 800 samples at the midpoint (128).
      const n = 800;
      const b = new DataView(new ArrayBuffer(44 + n));
      const str = (o: number, t: string) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF'); b.setUint32(4, 36 + n, true); str(8, 'WAVEfmt ');
      b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
      b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true);
      str(36, 'data'); b.setUint32(40, n, true);
      for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
      silentEl = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })));
      silentEl.loop = true;
      silentEl.setAttribute('x-webkit-airplay', 'deny');
    }
    if (silentEl.paused) void silentEl.play().catch(() => {});
  } catch {
    /* best effort */
  }
}

const UI_SOUNDS: ReadonlySet<SoundName> = new Set<SoundName>(['button', 'tick', 'coin', 'countdown']);

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private buses: { sfx: GainNode; saw: GainNode; ui: GainNode; music: GainNode } | null = null;
  /** Music chain: stems → duck (saw / big moments) → music bus (user volume); lead stem also via leadGain (intensity). */
  private duckGain: GainNode | null = null;
  private leadGain: GainNode | null = null;
  private intensity = 0;
  private lastCoin = 0;
  private vol: Volumes = { master: 0.8, sfx: 0.9, saw: 0.7, ui: 0.6, music: 0.4 };
  /** Music: the loop is rendered once (lazy, code-split) and played with a native loop — no per-note scheduling. */
  private musicBuffers = new Map<MusicTrack, Promise<Stems | null>>();
  private track: MusicTrack = 'sawdust';
  private musicSrc: AudioBufferSourceNode[] | null = null;
  private musicWanted = false;
  private lastPreview = 0;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private wood: WoodSound = woodSound(null);
  /** Playing loop: context time it started, loop length and beat length (s). Null when music is off. */
  private loop: { start: number; length: number; beat: number } | null = null;
  private saw: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode } | null = null;

  /** Colour the saw / cut / place sounds like this wood species (unknown → neutral). Cheap: swaps a parameter set. */
  setMaterial(material: string | null | undefined) {
    this.wood = woodSound(material);
  }

  /**
   * Position within the current beat (0..1) of the playing music, from the loop's start time, its tempo and the
   * audio clock (minus output latency, i.e. what the player is hearing now). Null when no music is playing.
   */
  beatPhase(): number | null {
    const ctx = this.ctx;
    const loop = this.loop;
    if (!ctx || !loop || !this.musicSrc || ctx.state !== 'running') return null;
    const latency = (ctx.outputLatency || 0) || ctx.baseLatency || 0;
    const t = ctx.currentTime - latency - loop.start;
    if (t < 0) return null;
    const phase = (t % loop.length) / loop.beat;
    return phase - Math.floor(phase);
  }

  /** Is the music on a beat right now (±BEAT_WINDOW_MS)? Null when no music is playing. */
  onBeat(): boolean | null {
    const phase = this.beatPhase();
    return phase === null || !this.loop ? null : isOnBeat(phase, BEAT_WINDOW_MS, 60 / this.loop.beat);
  }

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
    if (!on) {
      this.sawStop();
      silentEl?.pause();
    }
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
        this.duckGain = this.ctx.createGain();
        this.duckGain.connect(this.buses.music);
        this.leadGain = this.ctx.createGain();
        this.leadGain.connect(this.duckGain);
        this.leadGain.gain.value = LEAD_MIN + (1 - LEAD_MIN) * this.intensity;
        this.applyVolumes(false);
        const len = this.ctx.sampleRate * 1.5;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      preferMediaSession();
      this.resume(true);
      this.syncMusic();
    } catch {
      this.ctx = null;
    }
  }

  /**
   * Render the current track in the background before any gesture, so music can start the instant the
   * first tap unlocks audio. Only when music is wanted (sound on, music volume up); worker-only, so it
   * never blocks the page.
   */
  prewarmMusic() {
    if (!this.enabled || this.vol.music <= 0.001 || !hasWorker()) return;
    prerender(this.track).catch(() => {});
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
    const want = this.enabled && this.vol.music > 0.001 && !!this.ctx && !!this.buses;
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
      // Rendered at MUSIC_RATE (the browser resamples on play); falls back to the context rate if a
      // browser rejects the lower rate. A worker timeout means a slow device: no music, no retry.
      pending = renderTrack(ctx, MUSIC_RATE, track)
        .catch((e) => (e instanceof WorkerTimeout ? null : renderTrack(ctx, ctx.sampleRate, track)))
        .catch(() => null);
      this.musicBuffers.set(track, pending);
    }
    const stems = await pending;
    const { TRACKS } = await import('./music');
    const duck = this.duckGain;
    const lead = this.leadGain;
    if (!stems || !duck || !lead || !this.musicWanted || this.musicSrc || this.ctx !== ctx || this.track !== track) return;
    const t = ctx.currentTime;
    const startAt = t + 0.02;
    this.loop = { start: startAt, length: stems.base.duration, beat: 60 / TRACKS[track].bpm };
    // Both stems start at the same context time with the same loop points, so they stay sample-locked.
    this.musicSrc = [stems.base, stems.lead].map((buffer, i) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(i ? lead : duck);
      src.start(startAt);
      return src;
    });
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(0, t);
    bus.gain.setTargetAtTime(Math.min(1, this.vol.music), t, 0.15); // short fade-in (~0.5 s)
  }

  private stopMusic() {
    const srcs = this.musicSrc;
    const ctx = this.ctx;
    const bus = this.buses?.music;
    this.musicSrc = null;
    this.loop = null;
    if (!srcs || !ctx || !bus) return;
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, 0.15);
    for (const src of srcs) {
      try {
        src.stop(t + 0.8);
      } catch {
        /* already stopped */
      }
      src.onended = () => src.disconnect();
    }
  }

  suspend() {
    this.sawStop();
    silentEl?.pause();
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

  /** Noise that fades in for 60 % of `dur`, then out: a crowd-like swell. */
  private noiseSwell(ctx: Ctx, out: AudioNode, t: number, dur: number, freq: number, q: number, vol: number) {
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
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

  /** The material's resonant ping (hard woods ring briefly); nothing for profiles without one. */
  private ping(ctx: Ctx, out: AudioNode, t: number) {
    const w = this.wood;
    if (w.pingHz > 0) this.tone(ctx, out, t, w.pingHz, 0.25, w.pingVol, 'sine');
  }

  /** Music intensity 0..1 (share of the outline filled): the lead stem fades from faint to full. */
  setMusicIntensity(v: number) {
    this.intensity = Math.min(1, Math.max(0, v || 0));
    if (this.ctx && this.leadGain) this.leadGain.gain.setTargetAtTime(LEAD_MIN + (1 - LEAD_MIN) * this.intensity, this.ctx.currentTime, 0.8);
  }

  /** Dip the music ~5 dB (fast attack, gentle release). With `hold` it releases by itself, unless the saw is running. */
  private duck(down: boolean, hold = 0) {
    if (!this.ctx || !this.duckGain) return;
    const g = this.duckGain.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(down ? DUCK : 1, t, down ? 0.02 : 0.13);
    if (down && hold && !this.saw) g.setTargetAtTime(1, t + hold, 0.13);
  }

  play(name: SoundName, opts: PlayOptions = {}) {
    const r = this.ready(UI_SOUNDS.has(name) ? 'ui' : 'sfx');
    if (!r) return;
    const { ctx, out } = r;
    const t = ctx.currentTime + 0.005;
    const step = opts.step ?? 0;
    const w = this.wood;
    switch (name) {
      case 'cut':
        this.noiseBurst(ctx, out, t, 0.18 * w.decay, 2600 * w.bright, 0.8 * w.q, 0.5);
        this.tone(ctx, out, t, 140 * w.pitch, 0.18 * w.decay, 0.35 * w.thud, 'triangle', 70 * w.pitch);
        this.noiseBurst(ctx, out, t + 0.03, 0.12 * w.decay, 900 * w.bright, 1.5 * w.q, 0.25);
        this.ping(ctx, out, t);
        break;
      case 'place':
        this.tone(ctx, out, t, 210 * w.pitch, 0.09 * w.decay, 0.35 * w.thud, 'sine', 160 * w.pitch);
        this.noiseBurst(ctx, out, t, 0.04 * w.decay, 1800 * w.bright, 2 * w.q, 0.18);
        this.ping(ctx, out, t);
        break;
      case 'pickup':
        this.noiseBurst(ctx, out, t, 0.05, 3200, 3, 0.08);
        break;
      case 'snap':
        this.tone(ctx, out, t, 420 * w.pitch, 0.06 * w.decay, 0.3, 'triangle', 300 * w.pitch);
        this.noiseBurst(ctx, out, t, 0.03 * w.decay, 4000 * w.bright, 3 * w.q, 0.2);
        this.ping(ctx, out, t);
        break;
      case 'fit':
        this.woodNote(ctx, out, t, 659.25, 0.22);
        this.woodNote(ctx, out, t + 0.07, 987.77, 0.16);
        break;
      case 'solve':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.woodNote(ctx, out, t + i * 0.09, f, 0.25));
        this.woodNote(ctx, out, t + 0.42, 1318.5, 0.14);
        this.duck(true, 0.6);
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
      case 'perfect': {
        const f = pentatonicFreq(step);
        this.tone(ctx, out, t, f, 0.45, 0.24);
        this.tone(ctx, out, t, f * 2, 0.16, 0.07);
        this.noiseBurst(ctx, out, t, 0.02, 3000, 2, 0.05);
        break;
      }
      case 'star': {
        const i = Math.min(2, Math.max(0, Math.floor(step) || 0));
        this.woodNote(ctx, out, t, STAR_NOTES[i], 0.24);
        this.tone(ctx, out, t + 0.03, STAR_NOTES[i] * 2, 0.3, 0.05);
        break;
      }
      case 'coin': {
        if (ctx.currentTime - this.lastCoin < 0.045) break;
        this.lastCoin = ctx.currentTime;
        this.noiseBurst(ctx, out, t, 0.025, 1800 + Math.random() * 900, 3, 0.1);
        this.tone(ctx, out, t, 760 + Math.random() * 380, 0.03, 0.07);
        break;
      }
      case 'streak':
        this.woodNote(ctx, out, t, 523.25, 0.2);
        this.woodNote(ctx, out, t + 0.1, 783.99, 0.22);
        break;
      case 'achievement':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.woodNote(ctx, out, t + i * 0.12, f, 0.2));
        this.tone(ctx, out, t + 0.36, 2093, 0.5, 0.04);
        break;
      case 'slowmo': {
        // A filtered noise sweep that falls in pitch, like the saw winding down in slow motion.
        if (!this.noise) break;
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 1.4 * w.q;
        f.frequency.setValueAtTime(1800 * w.bright, t);
        f.frequency.exponentialRampToValueAtTime(220 * w.bright, t + 0.45);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.28, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        src.connect(f).connect(g).connect(out);
        src.start(t, Math.random());
        src.stop(t + 0.52);
        break;
      }
      case 'ovation': {
        // Crowd: filtered noise swelling over ~0.4 s plus two soft vowel-ish glides; stamp lands at +0.42 s.
        this.noiseSwell(ctx, out, t, 0.7, 700, 0.5, 0.1);
        this.tone(ctx, out, t, 280, 0.6, 0.035, 'sine', 360);
        this.tone(ctx, out, t, 420, 0.6, 0.02, 'sine', 520);
        const s = t + 0.42;
        this.tone(ctx, out, s, 110 * w.pitch, 0.16, 0.4 * Math.min(1.2, w.thud), 'triangle', 60);
        this.noiseBurst(ctx, out, s, 0.05, 1200 * w.bright, 1, 0.2);
        this.duck(true, 1);
        break;
      }
      case 'rankup':
        [392, 523.25, 659.25, 783.99].forEach((f, i) => this.woodNote(ctx, out, t + i * 0.1, f, 0.22));
        [523.25, 659.25, 1046.5].forEach((f) => this.woodNote(ctx, out, t + 0.46, f, 0.18));
        this.duck(true, 0.8);
        break;
      case 'countdown':
        this.tone(ctx, out, t, 880, 0.07, 0.15);
        this.noiseBurst(ctx, out, t, 0.015, 3000, 3, 0.05);
        break;
      case 'fail':
        this.tone(ctx, out, t, 392, 0.3, 0.2, 'sine', 370);
        this.tone(ctx, out, t + 0.17, 293.66, 0.45, 0.2, 'sine', 270);
        break;
      case 'jigsaw':
        for (let i = 0; i < 6; i++) this.noiseBurst(ctx, out, t + i * 0.04, 0.032, i % 2 ? 1500 : 2100, 1.2, 0.22);
        break;
      case 'chisel':
        this.tone(ctx, out, t, 200, 0.08, 0.35, 'triangle', 110);
        this.noiseBurst(ctx, out, t, 0.03, 1600, 2, 0.25);
        this.noiseBurst(ctx, out, t + 0.07, 0.05, 2400, 3, 0.2);
        this.tone(ctx, out, t + 0.07, 330, 0.06, 0.14, 'triangle', 180);
        break;
      case 'glue':
        this.noiseBurst(ctx, out, t, 0.12, 700, 0.7, 0.22, 'lowpass');
        this.tone(ctx, out, t, 180, 0.14, 0.2, 'sine', 90);
        this.tone(ctx, out, t + 0.12, 300, 0.05, 0.22, 'sine', 700);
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
    filter.frequency.value = 1800 * this.wood.bright;
    filter.Q.value = 1.2 * this.wood.q;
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
    this.duck(true);
  }

  sawUpdate(intensity: number, overWood: boolean) {
    if (!this.saw || !this.ctx) return;
    const t = this.ctx.currentTime;
    const v = overWood ? Math.min(0.32, 0.06 + intensity * 0.3) : 0.02;
    this.saw.gain.gain.setTargetAtTime(v, t, 0.04);
    this.saw.filter.frequency.setTargetAtTime((1400 + intensity * 1800) * this.wood.bright, t, 0.05);
    this.saw.lfo.frequency.setTargetAtTime(8 + intensity * 10, t, 0.05);
  }

  sawStop() {
    if (!this.saw || !this.ctx) {
      this.saw = null;
      return;
    }
    const { src, gain, lfo } = this.saw;
    const t = this.ctx.currentTime;
    this.saw = null;
    this.duck(false);
    gain.gain.setTargetAtTime(0, t, 0.03);
    src.stop(t + 0.15);
    lfo.stop(t + 0.15);
  }
}

export const audio = new AudioManager();
