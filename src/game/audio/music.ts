/**
 * Background music: two calm loops, each rendered once offline into a seamlessly looping
 * AudioBuffer. Pure Web Audio — no files, no samples, no dependencies.
 *
 *  - Sawdust: lo-fi FM electric piano in C, 72 BPM. Cmaj9 – Am9 – Dm9 – G13sus, then a
 *    Fmaj9/Em7 bridge, ending on G13 so bar 16 resolves into bar 1. A sparse lazy hook
 *    (G–E–D–E on the "and" of 1) with a call in one bar and an answer in the next.
 *  - Dusk: ambient pad + kalimba in C, 64 BPM, chords every 2 bars:
 *    Cmaj7 – Am9 – Fmaj7 – G6 | Em7 – Am9 – Dm9 – G6 (→ Cmaj7), pentatonic kalimba hook.
 *
 * The composition and the rendering are pure JS (tested in node, rendered in a Web Worker); only the
 * final AudioBuffers need Web Audio.
 */

import { makeAudioBuffer } from '../platform/support';

export type TrackId = 'sawdust' | 'dusk';

const SPEC: Record<TrackId, { name: string; blurb: string; bpm: number; bars: number }> = {
  sawdust: { name: 'Sawdust', blurb: 'Lo-fi electric piano', bpm: 72, bars: 16 },
  dusk: { name: 'Dusk', blurb: 'Ambient kalimba and pad', bpm: 64, bars: 16 },
};

export const TRACKS: Record<TrackId, { name: string; blurb: string; bpm: number; bars: number; seconds: number }> = {
  sawdust: { ...SPEC.sawdust, seconds: (SPEC.sawdust.bars * 4 * 60) / SPEC.sawdust.bpm },
  dusk: { ...SPEC.dusk, seconds: (SPEC.dusk.bars * 4 * 60) / SPEC.dusk.bpm },
};

export type Voice = 'keys' | 'lead' | 'bass' | 'pad' | 'kalimba';
export interface Note {
  /** start, seconds */
  time: number;
  /** nominal length, seconds (when the note is released; tails ring a little longer) */
  duration: number;
  /** MIDI pitch */
  pitch: number;
  voice: Voice;
  /** 0..1 */
  velocity: number;
}

export interface Chord {
  name: string;
  /** start, in beats from the loop start */
  beat: number;
  beats: number;
  /** bass / pad root, MIDI */
  root: number;
  /** close voicing above the root, MIDI */
  voicing: number[];
}

/** Pitch classes of the melody / kalimba scale per track. */
export const SCALE_PCS: Record<TrackId, number[]> = {
  sawdust: [0, 2, 4, 5, 7, 9, 11], // C major (melody is mostly pentatonic, F/B only as chord tones)
  dusk: [0, 2, 4, 7, 9], // C major pentatonic
};

export const pitchClass = (m: number) => ((m % 12) + 12) % 12;

// ---------------------------------------------------------------- harmony

const SAW_CHORDS: Record<string, { root: number; voicing: number[] }> = {
  Cmaj9: { root: 36, voicing: [52, 55, 59, 62] }, // E G B D
  Am9: { root: 45, voicing: [52, 55, 59, 60] }, // E G B C
  Dm9: { root: 38, voicing: [53, 57, 60, 64] }, // F A C E
  G13sus: { root: 43, voicing: [53, 57, 62, 64] }, // F A D E
  G13: { root: 43, voicing: [53, 57, 59, 64] }, // F A B E
  Fmaj9: { root: 41, voicing: [52, 55, 57, 60] }, // E G A C
  Em7: { root: 40, voicing: [52, 55, 59, 62] }, // E G B D
};
const SAW_BARS = [
  'Cmaj9', 'Am9', 'Dm9', 'G13sus|G13', 'Cmaj9', 'Am9', 'Fmaj9', 'Em7',
  'Fmaj9', 'Em7', 'Dm9', 'Cmaj9', 'Fmaj9', 'Em7', 'Dm9', 'G13sus|G13',
];

const DUSK_CHORDS: Record<string, { root: number; voicing: number[] }> = {
  Cmaj7: { root: 36, voicing: [52, 55, 59, 64] }, // E G B E
  Am9: { root: 45, voicing: [52, 55, 59, 60] }, // E G B C
  Fmaj7: { root: 41, voicing: [52, 57, 60, 64] }, // E A C E
  G6: { root: 43, voicing: [52, 55, 59, 62] }, // E G B D
  Em7: { root: 40, voicing: [50, 55, 59, 62] }, // D G B D
  Dm9: { root: 38, voicing: [53, 57, 60, 64] }, // F A C E
};
const DUSK_SEGS = ['Cmaj7', 'Am9', 'Fmaj7', 'G6', 'Em7', 'Am9', 'Dm9', 'G6'];

export function progression(track: TrackId): Chord[] {
  const out: Chord[] = [];
  if (track === 'sawdust') {
    SAW_BARS.forEach((bar, i) => {
      const parts = bar.split('|');
      const beats = 4 / parts.length;
      parts.forEach((name, j) => out.push({ name, beat: i * 4 + j * beats, beats, ...SAW_CHORDS[name] }));
    });
  } else {
    DUSK_SEGS.forEach((name, i) => out.push({ name, beat: i * 8, beats: 8, ...DUSK_CHORDS[name] }));
  }
  return out;
}

/** The chord sounding at time t (seconds). */
export function chordAt(track: TrackId, t: number): Chord {
  const beat = t / (60 / TRACKS[track].bpm);
  const prog = progression(track);
  let c = prog[0];
  for (const ch of prog) if (ch.beat <= beat + 1e-9) c = ch;
  return c;
}

/** Pitch classes of a chord (root + voicing). */
export const chordPcs = (c: Chord) => [...new Set([c.root, ...c.voicing].map(pitchClass))];

// ---------------------------------------------------------------- melody

/** [eighth within a 2-bar phrase, MIDI, length in eighths] */
type Step = [number, number, number];

// Sawdust: 8 two-bar phrases. Hook = lazy pickup on the "and" of 1, then a held note; the
// following bar answers low. The second 8 bars keep the rhythm and lift the contour.
const SAW_MELODY: Step[][] = [
  [[1, 79, 1], [2, 76, 2], [4, 74, 1], [5, 76, 5], [12, 72, 1], [13, 69, 3]], // Cmaj9 Am9
  [[1, 77, 1], [2, 76, 2], [4, 74, 1], [5, 72, 5], [12, 74, 1], [13, 69, 1], [14, 67, 2]], // Dm9 G13
  [[1, 79, 1], [2, 76, 2], [4, 74, 1], [5, 76, 3], [10, 79, 1], [11, 76, 1], [12, 72, 4]], // Cmaj9 Am9
  [[2, 72, 1], [3, 74, 1], [4, 76, 4], [10, 74, 1], [11, 71, 3]], // Fmaj9 Em7
  [[1, 81, 1], [2, 79, 2], [4, 76, 1], [5, 79, 5], [12, 74, 1], [13, 71, 3]], // Fmaj9 Em7
  [[1, 77, 1], [2, 76, 2], [4, 74, 1], [5, 72, 5], [12, 76, 1], [13, 79, 3]], // Dm9 Cmaj9
  [[1, 81, 1], [2, 79, 2], [4, 76, 1], [5, 79, 3], [10, 79, 1], [11, 76, 1], [12, 74, 4]], // Fmaj9 Em7
  [[2, 74, 1], [3, 72, 1], [4, 69, 4], [11, 72, 1], [12, 74, 2], [14, 71, 2]], // Dm9 G13sus/G13
];

/** [eighth within the 2-bar chord segment, MIDI] */
type Pluck = [number, number];
// Dusk kalimba: the same rising figure on every chord (the hook), endings vary.
const DUSK_KALIMBA: Pluck[][] = [
  [[0, 76], [2, 79], [3, 84], [5, 79], [8, 86], [10, 84], [11, 79]], // Cmaj7
  [[0, 76], [2, 79], [3, 84], [5, 81], [8, 88], [10, 84], [11, 81]], // Am9
  [[0, 72], [2, 76], [3, 81], [5, 79], [8, 84], [10, 81], [11, 76]], // Fmaj7
  [[0, 74], [2, 79], [3, 86], [5, 81], [8, 79], [9, 76], [10, 74], [13, 79]], // G6
  [[0, 76], [2, 79], [3, 86], [5, 79], [8, 88], [10, 86], [11, 79], [14, 76]], // Em7
  [[0, 76], [2, 81], [3, 84], [5, 88], [8, 86], [10, 84], [11, 81]], // Am9
  [[0, 74], [2, 81], [3, 84], [5, 81], [8, 86], [10, 84], [12, 81]], // Dm9
  [[0, 79], [2, 81], [3, 86], [5, 79], [8, 74], [10, 76], [12, 79]], // G6 → back to Cmaj7
];

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- composition

export function composition(track: TrackId): Note[] {
  const beat = 60 / TRACKS[track].bpm;
  const eighth = beat / 2;
  const rnd = mulberry32(track === 'sawdust' ? 0x5a3d : 0xd05c);
  const notes: Note[] = [];
  const prog = progression(track);

  if (track === 'sawdust') {
    // keys: slightly strummed close voicings
    for (const c of prog) {
      const bar = Math.floor(c.beat / 4);
      let hits: [number, number, number][]; // [beat offset, beats, velocity]
      if (c.beats < 4) hits = [[0, c.beats, 0.58]];
      else if (bar % 2 === 0) hits = [[0, 2.5, 0.6], [2.5, 1.5, 0.42]];
      else if (bar >= 8) hits = [[0, 3, 0.55], [3, 1, 0.36]];
      else hits = [[0, 4, 0.55]];
      for (const [off, len, vel] of hits) {
        const t0 = (c.beat + off) * beat;
        c.voicing.forEach((p, i) => {
          const strum = i * 0.013 + rnd() * 0.004;
          notes.push({
            time: t0 + strum,
            duration: len * beat - strum - 0.06,
            pitch: p,
            voice: 'keys',
            velocity: vel * (0.92 + rnd() * 0.08) * (i === c.voicing.length - 1 ? 1 : 0.9),
          });
        });
      }
      // bass: round root, syncopated answer on the "and" of 3
      const bassHits: [number, number, number][] = c.beats < 4 ? [[0, c.beats - 0.25, 0.8]] : [[0, 2.3, 0.85], [2.5, 1.3, 0.5]];
      for (const [off, len, vel] of bassHits) {
        notes.push({ time: (c.beat + off) * beat, duration: len * beat, pitch: c.root, voice: 'bass', velocity: vel });
      }
    }
    SAW_MELODY.forEach((phrase, k) => {
      for (const [e, pitch, len] of phrase) {
        notes.push({
          time: (k * 16 + e) * eighth + rnd() * 0.008,
          duration: len * eighth,
          pitch,
          voice: 'lead',
          velocity: (e % 4 === 1 || e % 4 === 0 ? 0.66 : 0.56) * (0.94 + rnd() * 0.06),
        });
      }
    });
  } else {
    for (const c of prog) {
      const t0 = c.beat * beat;
      const dur = c.beats * beat;
      notes.push({ time: t0, duration: dur, pitch: c.root, voice: 'pad', velocity: 0.8 });
      for (const p of c.voicing) notes.push({ time: t0, duration: dur, pitch: p, voice: 'pad', velocity: 0.6 });
    }
    DUSK_KALIMBA.forEach((seg, k) => {
      for (const [e, pitch] of seg) {
        const strong = e === 0 || e === 8;
        notes.push({
          time: (k * 16 + e) * eighth + rnd() * 0.006,
          duration: 1.0,
          pitch,
          voice: 'kalimba',
          velocity: (strong ? 0.72 : 0.54) * (0.9 + rnd() * 0.1),
        });
      }
    });
  }
  return notes.sort((a, b) => a.time - b.time || a.pitch - b.pitch);
}

// ---------------------------------------------------------------- rendering
//
// Voices are synthesised sample by sample into Float32Arrays (an OscillatorNode costs ~40 ns per
// sample inside an OfflineAudioContext, a plain loop ~5 ns), then one OfflineAudioContext adds the
// space and tone: dry stem → master lowpass, and dry → ConvolverNode (generated IR) → wet → lowpass.

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const TAIL = 6; // seconds rendered past the loop end (reverb, echoes, pad release), wrapped onto the start
const TARGET_PEAK = 0.48;
const TARGET_RMS = 0.085;
const FADE = 256; // samples: every voice ends on a short linear ramp to exactly 0

const TABLE = 4096;
const SINE = (() => {
  const t = new Float32Array(TABLE + 1);
  for (let i = 0; i <= TABLE; i++) t[i] = Math.sin((2 * Math.PI * i) / TABLE);
  return t;
})();
/** sin(2π·ph), ph in cycles, ph >= 0 */
function sine(ph: number) {
  const x = ph * TABLE;
  const n = x | 0;
  const i = n & (TABLE - 1);
  return SINE[i] + (SINE[i + 1] - SINE[i]) * (x - n);
}

interface Ctx {
  sr: number;
  len: number;
  /** pitch multiplier per 64-sample block (slow tape wow, integer cycles per loop) */
  wow: Float32Array;
}

function makeCtx(sr: number, len: number, seconds: number, cents: number): Ctx {
  const rate = Math.max(1, Math.round(0.55 * seconds)) / seconds;
  const wow = new Float32Array((len >> 6) + 2);
  for (let b = 0; b < wow.length; b++) wow[b] = Math.pow(2, (cents * Math.sin((2 * Math.PI * rate * b * 64) / sr)) / 1200);
  return { sr, len, wow };
}

const fadeOut = (i: number, n: number) => (i > n - FADE ? (n - i) / FADE : 1);

/** Rhodes-like voice: 1:1 sine phase-modulation pair, index decaying ~2.5 → 0.3, plus a quiet fast 14:1 tine. */
function ep(c: Ctx, bus: Float32Array, n: Note, level: number) {
  const { sr, wow } = c;
  const s0 = Math.round(n.time * sr);
  const f = mtof(n.pitch);
  const inc = f / sr;
  const rel = Math.round(Math.max(0.05, n.duration) * sr);
  const len = Math.min(c.len - s0, rel + Math.round(0.11 * 9 * sr));
  const att = Math.round(0.008 * sr);
  const tau = Math.max(0.7, Math.min(2.2, 2.2 - (n.pitch - 48) * 0.045)); // low notes ring longer
  const kd = Math.exp(-1 / (tau * sr));
  const kr = Math.exp(-1 / (0.11 * sr));
  const ki = Math.exp(-1 / (0.2 * sr));
  const kt = Math.exp(-1 / (0.018 * sr));
  const peak = level * n.velocity;
  let idx = (1.6 + 1.2 * n.velocity - 0.3) / (2 * Math.PI); // in cycles
  const idxEnd = 0.3 / (2 * Math.PI);
  const tine = f * 14 < 7000 ? 0.05 : 0;
  let tineAmp = tine;
  let pc = 0, pm = 0, pt = 0, dec = 1;
  for (let i = 0; i < len; i++) {
    const m = inc * wow[(s0 + i) >> 6];
    pm += m; if (pm >= 1) pm -= 1;
    pc += m; if (pc >= 1) pc -= 1;
    let y = sine(pc + 2 + (idxEnd + idx) * sine(pm));
    idx *= ki;
    if (tineAmp > 1e-5) {
      pt += 14 * m; if (pt >= 1) pt -= Math.floor(pt);
      y += tineAmp * sine(pt);
      tineAmp *= kt;
    }
    const a = (i < att ? i / att : 1) * dec * fadeOut(i, len);
    dec *= i >= rel ? kd * kr : kd;
    bus[s0 + i] += peak * a * y;
  }
}

/** Round bass: triangle through a 2-pole ~300 Hz lowpass. */
function bass(c: Ctx, bus: Float32Array, n: Note, level: number) {
  const { sr } = c;
  const s0 = Math.round(n.time * sr);
  const inc = mtof(n.pitch) / sr;
  const rel = Math.round(n.duration * sr);
  const len = Math.min(c.len - s0, rel + Math.round(0.6 * sr));
  const att = Math.round(0.018 * sr);
  const kd = Math.exp(-1 / (1.1 * sr));
  const kr = Math.exp(-1 / (0.07 * sr));
  const a1 = 1 - Math.exp((-2 * Math.PI * 300) / sr);
  let ph = 0, l1 = 0, l2 = 0, dec = 1;
  const peak = level * n.velocity;
  for (let i = 0; i < len; i++) {
    ph += inc; if (ph >= 1) ph -= 1;
    const tri = 4 * Math.abs(ph - 0.5) - 1;
    l1 += a1 * (tri - l1);
    l2 += a1 * (l1 - l2);
    const a = (i < att ? i / att : 1) * dec * fadeOut(i, len);
    dec *= i >= rel ? kd * kr : kd;
    bus[s0 + i] += peak * a * l2;
  }
}

/** Kalimba / music box: sine with quiet, faster-decaying 2nd and 3rd partials. */
function kalimba(c: Ctx, bus: Float32Array, n: Note, level: number) {
  const { sr } = c;
  const s0 = Math.round(n.time * sr);
  const inc = mtof(n.pitch) / sr;
  const len = Math.min(c.len - s0, Math.round(0.34 * 8 * sr));
  const att = Math.round(0.003 * sr);
  const k1 = Math.exp(-1 / (0.34 * sr)), k2 = Math.exp(-1 / (0.14 * sr)), k3 = Math.exp(-1 / (0.07 * sr));
  let ph = 0, a1 = 1, a2 = 0.12, a3 = 0.05;
  const peak = level * n.velocity;
  for (let i = 0; i < len; i++) {
    ph += inc; if (ph >= 1) ph -= 1;
    const y = a1 * sine(ph) + a2 * sine(2 * ph) + a3 * sine(3 * ph);
    a1 *= k1; a2 *= k2; a3 *= k3;
    bus[s0 + i] += peak * (i < att ? i / att : 1) * fadeOut(i, len) * y;
  }
}

function polyBlep(t: number, dt: number) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

/**
 * Warm pad chord: per note a band-limited saw (−6 ct, left) and a triangle (+6 ct, right); the root
 * gets sine + triangle. Each side goes through a lowpass that opens 650 → 1600 Hz and settles to
 * 950 Hz; linear 1.6 s attack, 2.2 s release (overlapping the next chord).
 */
function padChord(c: Ctx, left: Float32Array, right: Float32Array, ns: Note[]) {
  const { sr, wow } = c;
  const ATT = 1.6, REL = 2.2;
  const s0 = Math.round(ns[0].time * sr);
  const hold = Math.round(ns[0].duration * sr);
  const len = Math.min(c.len - s0, hold + Math.round(REL * sr));
  const att = Math.round(ATT * sr);
  const sides = [new Float32Array(len), new Float32Array(len)];
  ns.forEach((n, j) => {
    const root = j === 0 && n.pitch < 48;
    for (let s = 0; s < 2; s++) {
      const out = sides[s];
      const inc = (mtof(n.pitch) * Math.pow(2, (s === 0 ? -6 : 6) / 1200)) / sr;
      const lvl = n.velocity * (root ? (s === 0 ? 0.035 : 0.02) : s === 0 ? 0.018 : 0.035);
      let ph = (j * 0.37 + s * 0.21) % 1;
      if (s === 1) {
        for (let i = 0; i < len; i++) {
          ph += inc * wow[(s0 + i) >> 6]; if (ph >= 1) ph -= 1;
          out[i] += lvl * (4 * Math.abs(ph - 0.5) - 1);
        }
      } else if (root) {
        for (let i = 0; i < len; i++) {
          ph += inc * wow[(s0 + i) >> 6]; if (ph >= 1) ph -= 1;
          out[i] += lvl * sine(ph);
        }
      } else {
        for (let i = 0; i < len; i++) {
          const dt = inc * wow[(s0 + i) >> 6];
          ph += dt; if (ph >= 1) ph -= 1;
          out[i] += lvl * (2 * ph - 1 - polyBlep(ph, dt));
        }
      }
    }
  });
  const cutoff = (i: number) =>
    i < hold / 2 ? 650 + (950 * i) / (hold / 2) : 1600 - (650 * (i - hold / 2)) / (len - hold / 2);
  sides.forEach((buf, s) => {
    const dest = s === 0 ? left : right;
    let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
    const k = 1 / 0.6;
    for (let i = 0; i < len; i++) {
      if ((i & 31) === 0) {
        const g = Math.tan((Math.PI * cutoff(i)) / sr);
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
      }
      const v3 = buf[i] - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
      const env = i < att ? i / att : i < hold ? 1 : Math.max(0, (len - i) / (len - hold));
      dest[s0 + i] += env * v2;
    }
  });
}

/** Dotted-eighth style feedback echo, band-limited (250 Hz – 2 kHz) in the loop. Returns the wet signal. */
function echo(src: Float32Array, sr: number, time: number, feedback: number, level: number) {
  const d = Math.round(time * sr);
  const ring = new Float32Array(d);
  const out = new Float32Array(src.length);
  const aLp = 1 - Math.exp((-2 * Math.PI * 2000) / sr);
  const aHp = 1 - Math.exp((-2 * Math.PI * 250) / sr);
  let lp = 0, hp = 0, w = 0;
  for (let i = 0; i < src.length; i++) {
    const y = ring[w];
    lp += aLp * (y - lp);
    hp += aHp * (lp - hp);
    const filt = lp - hp;
    out[i] = filt * level;
    ring[w] = src[i] + filt * feedback;
    if (++w === d) w = 0;
  }
  return out;
}

function mixInto(L: Float32Array, R: Float32Array, bus: Float32Array, pan: number, gain = 1) {
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2;
  for (let i = 0; i < bus.length; i++) {
    L[i] += gl * bus[i];
    R[i] += gr * bus[i];
  }
}

/** Exponentially decaying, stereo-decorrelated noise that darkens as it decays. Two channels. */
function impulseResponse(sr: number, seconds: number, seed: number): Float32Array[] {
  const len = Math.round(seconds * sr);
  const pre = Math.round(0.012 * sr);
  return [0, 1].map((ch) => {
    const rnd = mulberry32(seed + ch * 7919);
    const d = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const cutoff = 4500 * Math.exp(-t * 1.2) + 800; // brighter early, darker tail
      const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
      lp += a * (rnd() * 2 - 1 - lp);
      const fadeIn = i < pre ? 0 : Math.min(1, (i - pre) / (0.01 * sr));
      const fadeEnd = Math.min(1, (len - i) / (0.05 * sr));
      d[i] = lp * Math.exp((-6.9 * t) / seconds) * fadeIn * fadeEnd;
    }
    return d;
  });
}

/** Web Audio's ConvolverNode IR normalisation (spec "normalizationScale"), so the mix matches what a ConvolverNode would give. */
function irScale(chans: Float32Array[], sr: number): number {
  let power = 0;
  for (const c of chans) for (let i = 0; i < c.length; i++) power += c[i] * c[i];
  power = Math.sqrt(power / (chans.length * chans[0].length));
  if (!Number.isFinite(power) || power < 0.000125) power = 0.000125;
  return (0.00125 / power) * (44100 / sr);
}

/** In-place iterative radix-2 FFT (n = re.length, a power of two). */
function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** FFT overlap-add convolution of `x` with each IR in `irs` (scaled by `k`), each output `x.length` long. */
function convolve(x: Float32Array, irs: Float32Array[], k: number): Float32Array[] {
  const m = irs[0].length;
  let n = 1;
  while (n < 2 * m) n <<= 1;
  const step = n - m + 1;
  const H = irs.map((h) => {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < m; i++) re[i] = h[i] * k;
    fft(re, im, false);
    return { re, im };
  });
  const outs = irs.map(() => new Float32Array(x.length));
  const xr = new Float64Array(n), xi = new Float64Array(n), yr = new Float64Array(n), yi = new Float64Array(n);
  for (let s = 0; s < x.length; s += step) {
    xr.fill(0);
    xi.fill(0);
    const end = Math.min(step, x.length - s);
    for (let i = 0; i < end; i++) xr[i] = x[s + i];
    fft(xr, xi, false);
    H.forEach((h, c) => {
      for (let i = 0; i < n; i++) {
        yr[i] = xr[i] * h.re[i] - xi[i] * h.im[i];
        yi[i] = xr[i] * h.im[i] + xi[i] * h.re[i];
      }
      fft(yr, yi, true);
      const o = outs[c];
      const lim = Math.min(n, x.length - s);
      for (let i = 0; i < lim; i++) o[s + i] += yr[i] / n;
    });
  }
  return outs;
}

/** Which stem a voice belongs to: the tune (melody / kalimba) is the lead, everything else the base. */
export const stemOf = (v: Voice): 'base' | 'lead' => (v === 'lead' || v === 'kalimba' ? 'lead' : 'base');

/** Base stem (stereo) + lead stem (mono, with its echo), dry. */
function synthesize(track: TrackId, c: Ctx) {
  const beat = 60 / TRACKS[track].bpm;
  const notes = composition(track);
  const L = new Float32Array(c.len);
  const R = new Float32Array(c.len);
  const lead = new Float32Array(c.len);
  const bus = () => new Float32Array(c.len);
  const tune = bus();
  if (track === 'sawdust') {
    const keys = bus(), low = bus();
    for (const n of notes) {
      if (n.voice === 'keys') ep(c, keys, n, 0.085);
      else if (n.voice === 'lead') ep(c, tune, n, 0.15);
      else if (n.voice === 'bass') bass(c, low, n, 0.16);
    }
    mixInto(L, R, keys, -0.12);
    mixInto(L, R, low, 0);
  } else {
    const padL = bus(), padR = bus();
    const chords = new Map<number, Note[]>();
    for (const n of notes) if (n.voice === 'pad') chords.set(n.time, [...(chords.get(n.time) ?? []), n]);
    for (const ns of chords.values()) padChord(c, padL, padR, ns);
    for (const n of notes) if (n.voice === 'kalimba') kalimba(c, tune, n, 0.13);
    mixInto(L, R, padL, -0.35);
    mixInto(L, R, padR, 0.35);
  }
  const [fb, lvl] = track === 'sawdust' ? [0.3, 0.22] : [0.34, 0.26];
  const wet = echo(tune, c.sr, beat * 0.75, fb, lvl);
  for (let i = 0; i < lead.length; i++) lead[i] = tune[i] + wet[i];
  return { L, R, lead };
}

/**
 * The dry stems: `L`/`R` = base (keys/pad/bass), `lead` = melody + echo (mono, centred).
 */
export interface DrySignal {
  L: Float32Array;
  R: Float32Array;
  lead: Float32Array;
}

/** The CPU-heavy part (pure JS, no Web Audio) — safe to run in a Web Worker. */
export function synthesizeDry(sampleRate: number, track: TrackId): DrySignal {
  const { seconds } = TRACKS[track];
  const total = Math.round(seconds * sampleRate) + Math.round(TAIL * sampleRate);
  return synthesize(track, makeCtx(sampleRate, total, seconds, track === 'sawdust' ? 3 : 4));
}

export interface MusicStems {
  /** Keys / pad / bass + reverb bed, stereo. */
  base: AudioBuffer;
  /** Melody + echo + reverb, mono. Same length as `base`, so both loop sample-locked. */
  lead: AudioBuffer;
}

/** Reverb sends at ~11 kHz (the reverb only carries content below ~5 kHz). Pure JS: runs in the worker. */
export interface Sends {
  /** L+R averaged, decimated. */
  base: Float32Array;
  lead: Float32Array;
  /** Decimation factor: 44.1/48 kHz → 4, 22.05 kHz → 2. */
  D: number;
}

const decimation = (sampleRate: number) => (sampleRate >= 32000 ? 4 : 2);

export function reverbSends(dry: DrySignal, sampleRate: number): Sends {
  const D = decimation(sampleRate);
  const total = dry.L.length;
  const n4 = Math.ceil(total / D) + 1;
  // Triangle (box*box) decimation kernel; sums to 1 (the base send averages L+R).
  const TRI = D === 4 ? [1, 2, 3, 4, 3, 2, 1].map((w) => w / 16) : [1, 2, 1].map((w) => w / 4);
  const half = (TRI.length - 1) / 2;
  const send = (a: Float32Array, b?: Float32Array) => {
    const sd = new Float32Array(n4);
    for (let j = 0; j < n4; j++) {
      let acc = 0;
      for (let k = 0; k < TRI.length; k++) {
        const i = j * D + k - half;
        if (i >= 0 && i < total) acc += TRI[k] * (b ? (a[i] + b[i]) * 0.5 : a[i]);
      }
      sd[j] = acc;
    }
    return sd;
  };
  return { base: send(dry.L, dry.R), lead: send(dry.lead), D };
}

/** The reverb: base send through the stereo IR (→ 2 channels), lead send through its mono fold-down. Pure JS: runs in the worker. */
export function reverbWet(sends: Sends, sampleRate: number, track: TrackId): Float32Array[] {
  const rate = sampleRate / sends.D;
  const ir = impulseResponse(rate, 2.6, track === 'sawdust' ? 101 : 202);
  const mono = new Float32Array(ir[0].length);
  for (let i = 0; i < mono.length; i++) mono[i] = (ir[0][i] + ir[1][i]) * Math.SQRT1_2;
  return [...convolve(sends.base, ir, irScale(ir, rate)), ...convolve(sends.lead, [mono], irScale([mono], rate))];
}

/** Dry + wet through a gentle master lowpass (tape-like), tail wrapped onto the start, loudness normalised. Pure JS: runs in the worker. */
export function finishLoop(dry: DrySignal, wetCh: Float32Array[], sampleRate: number, track: TrackId): Float32Array[] {
  const sawdust = track === 'sawdust';
  const loopLen = Math.round(TRACKS[track].seconds * sampleRate);
  const total = dry.L.length;
  const D = decimation(sampleRate);
  const wet = sawdust ? 0.3 : 0.38;
  const cutoff = sawdust ? 5500 : 5000;
  const w0 = (2 * Math.PI * cutoff) / sampleRate;
  const alpha = Math.sin(w0) / (2 * 0.6);
  const cos = Math.cos(w0);
  const b0 = (1 - cos) / 2 / (1 + alpha), b1 = 2 * b0;
  const a1 = (-2 * cos) / (1 + alpha), a2 = (1 - alpha) / (1 + alpha);
  const chans = [dry.L, dry.R, dry.lead].map((src, ch) => {
    const w = wetCh[ch];
    const n4 = w.length;
    const data = new Float32Array(loopLen);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0, o = 0; i < total; i++) {
      // The wet signal is interpolated back to full rate (Catmull-Rom); the lowpass removes the images.
      const j = (i / D) | 0;
      const t = (i - j * D) / D;
      const p0 = j > 0 ? w[j - 1] : 0, p1 = w[j], p2 = w[j + 1], p3 = j + 2 < n4 ? w[j + 2] : 0;
      const wv = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
      const x = src[i] + wet * wv;
      const y = b0 * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2; // RBJ lowpass (b2 = b0)
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      data[o] += y; // past the loop end the tail wraps onto the start
      if (++o === loopLen) o = 0;
    }
    return data;
  });

  // Loudness is normalised on the full mix (both stems, lead at full level).
  const [bl, br, ld] = chans;
  let peak = 0;
  let sq = 0;
  for (let i = 0; i < loopLen; i++) {
    const x = bl[i] + ld[i], y = br[i] + ld[i];
    sq += x * x + y * y;
    peak = Math.max(peak, Math.abs(x), Math.abs(y));
  }
  const rms = Math.sqrt(sq / (2 * loopLen));
  const k = peak > 0 ? Math.min(TARGET_PEAK / peak, TARGET_RMS / Math.max(rms, 1e-9)) : 1;
  for (const d of chans) for (let i = 0; i < loopLen; i++) d[i] *= k;
  return chans;
}

/** Final [baseL, baseR, lead] channels → the two looping stems. */
export function toStems(ctx: BaseAudioContext, chans: Float32Array[], sampleRate: number): MusicStems {
  return { base: makeAudioBuffer(ctx, [chans[0], chans[1]], sampleRate), lead: makeAudioBuffer(ctx, [chans[2]], sampleRate) };
}

/** The whole CPU-heavy pipeline → final [baseL, baseR, lead] channels. Pure JS: the worker runs this. */
export function renderChannels(sampleRate: number, track: TrackId): Float32Array[] {
  const dry = synthesizeDry(sampleRate, track);
  return finishLoop(dry, reverbWet(reverbSends(dry, sampleRate), sampleRate, track), sampleRate, track);
}
