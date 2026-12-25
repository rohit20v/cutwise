/**
 * Background music: "end of the day at the bench".
 * C major pentatonic melody over Am – F – C – G (one bar each, twice = 8 bars, 88 BPM),
 * marimba motif, round triangle bass, quiet wood-block tock on 2 & 4, faint shaker.
 * Rendered once offline into a seamlessly looping AudioBuffer (no files, no samples).
 */

const BPM = 88;
const BARS = 8;
export const MUSIC = { bpm: BPM, bars: BARS, seconds: (BARS * 4 * 60) / BPM };

export type Voice = 'marimba' | 'bass' | 'tock' | 'shaker';
export interface Note {
  /** start, seconds */
  time: number;
  /** nominal length, seconds (used for polyphony; tails may ring longer) */
  duration: number;
  /** MIDI pitch (0 for unpitched voices) */
  pitch: number;
  voice: Voice;
  /** 0..1 */
  velocity: number;
}

/** Pitch classes of the melody scale (C major pentatonic). */
export const SCALE_PCS = [0, 2, 4, 7, 9];
/** Bass roots/fifths per bar pitch classes (Am F C G, incl. chord fifths). */
export const BASS_PCS = [9, 4, 5, 0, 7, 2];

const BEAT = 60 / BPM;
const EIGHTH = BEAT / 2;

/** [eighth index within the 2-bar phrase, midi, length in eighths] */
type Step = [number, number, number];

// bars 1-2 (Am, F)
const A: Step[] = [
  [0, 76, 2], [2, 79, 1], [3, 81, 2], [5, 79, 1], [6, 76, 2],
  [8, 74, 2], [10, 72, 1], [11, 74, 2], [13, 72, 1], [14, 69, 2],
];
// bars 3-4 (C, G)
const B: Step[] = [
  [0, 79, 2], [2, 81, 1], [3, 84, 2], [5, 81, 1], [6, 79, 2],
  [8, 74, 2], [10, 76, 1], [11, 74, 2], [13, 72, 3],
];
// second pass: small variation (busier turn, a lifted answer, softer landing)
const A2: Step[] = [
  [0, 76, 2], [2, 79, 1], [3, 81, 2], [5, 84, 1], [6, 81, 1], [7, 79, 1],
  [8, 74, 2], [10, 72, 1], [11, 74, 2], [13, 76, 1], [14, 72, 2],
];
const B2: Step[] = [
  [0, 79, 2], [2, 81, 1], [3, 84, 2], [5, 84, 1], [6, 81, 1], [7, 79, 1],
  [8, 74, 2], [10, 76, 1], [11, 79, 2], [13, 76, 1], [14, 74, 2],
];

const BASS_ROOTS = [45, 41, 48, 43]; // A2 F2 C3 G2
const BASS_FIFTHS = [52, 48, 43, 50]; // E3 C3 G2 D3

export function composition(): Note[] {
  const notes: Note[] = [];
  const phrases: [Step[], number][] = [[A, 0], [B, 2], [A2, 4], [B2, 6]];
  for (const [steps, bar0] of phrases) {
    for (const [e, pitch, len] of steps) {
      const strong = e % 8 === 0;
      notes.push({
        time: (bar0 * 8 + e) * EIGHTH,
        duration: len * EIGHTH,
        pitch,
        voice: 'marimba',
        velocity: strong ? 0.8 : 0.62,
      });
    }
  }
  for (let bar = 0; bar < BARS; bar++) {
    const c = bar % 4;
    const t0 = bar * 4 * BEAT;
    notes.push({ time: t0, duration: BEAT * 1.8, pitch: BASS_ROOTS[c], voice: 'bass', velocity: 0.9 });
    notes.push({ time: t0 + 2 * BEAT, duration: BEAT * 1.5, pitch: BASS_FIFTHS[c], voice: 'bass', velocity: 0.65 });
    notes.push({ time: t0 + BEAT, duration: 0.08, pitch: 0, voice: 'tock', velocity: 0.5 });
    notes.push({ time: t0 + 3 * BEAT, duration: 0.08, pitch: 0, voice: 'tock', velocity: 0.38 });
    for (let b = 0; b < 4; b++) {
      notes.push({ time: t0 + b * BEAT + EIGHTH, duration: 0.06, pitch: 0, voice: 'shaker', velocity: b % 2 ? 0.28 : 0.2 });
    }
  }
  return notes.sort((a, b) => a.time - b.time);
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAIL = 1.5;
const FLOOR = 0.0001;

export async function renderMusicLoop(sampleRate: number): Promise<AudioBuffer> {
  const loopLen = Math.round(MUSIC.seconds * sampleRate);
  const total = loopLen + Math.round(TAIL * sampleRate);
  const ctx = new OfflineAudioContext(1, total, sampleRate);

  const out = ctx.createGain();
  out.gain.value = 0.8;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 4500;
  lp.Q.value = 0.5;
  lp.connect(out).connect(ctx.destination);

  // seeded noise for shaker
  const nBuf = ctx.createBuffer(1, Math.round(sampleRate * 0.2), sampleRate);
  const nd = nBuf.getChannelData(0);
  const rnd = mulberry32(1234);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;

  const env = (g: GainNode, t: number, peak: number, attack: number, decay: number) => {
    g.gain.setValueAtTime(FLOOR, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + attack + decay);
  };
  const osc = (type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, peak: number, attack: number, decay: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    env(g, t, peak, attack, decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(end);
    return o;
  };

  for (const n of composition()) {
    const t = n.time;
    const v = n.velocity;
    if (n.voice === 'marimba') {
      const f = mtof(n.pitch);
      const d = Math.max(0.5, Math.min(1.4, n.duration * 1.6));
      osc('sine', f, t, t + d + 0.05, lp, 0.2 * v, 0.004, d);
      osc('sine', f * 4, t, t + 0.2, lp, 0.045 * v, 0.003, 0.12);
    } else if (n.voice === 'bass') {
      const bl = ctx.createBiquadFilter();
      bl.type = 'lowpass';
      bl.frequency.value = 420;
      bl.connect(lp);
      const d = n.duration + 0.25;
      osc('triangle', mtof(n.pitch), t, t + d + 0.05, bl, 0.3 * v, 0.02, d);
    } else if (n.voice === 'tock') {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1100, t);
      o.frequency.exponentialRampToValueAtTime(700, t + 0.04);
      const g = ctx.createGain();
      env(g, t, 0.07 * v, 0.002, 0.05);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + 0.1);
    } else {
      const s = ctx.createBufferSource();
      s.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3800;
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      env(g, t, 0.05 * v, 0.006, 0.05);
      s.connect(bp).connect(g).connect(lp);
      s.start(t);
      s.stop(t + 0.1);
    }
  }

  const rendered = await ctx.startRendering();
  const src = rendered.getChannelData(0);
  const data = new Float32Array(loopLen);
  data.set(src.subarray(0, loopLen));
  // wrap the overrunning tail onto the start so the loop is seamless
  const tailLen = Math.min(total - loopLen, loopLen);
  for (let i = 0; i < tailLen; i++) data[i] += src[loopLen + i];
  // headroom-safe: normalise to a fixed peak
  let peak = 0;
  for (let i = 0; i < loopLen; i++) peak = Math.max(peak, Math.abs(data[i]));
  const k = peak > 0 ? 0.5 / peak : 1;
  for (let i = 0; i < loopLen; i++) data[i] *= k;

  const buf = new AudioBuffer({ length: loopLen, sampleRate, numberOfChannels: 1 });
  buf.copyToChannel(data, 0);
  return buf;
}
