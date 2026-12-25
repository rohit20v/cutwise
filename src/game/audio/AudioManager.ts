/**
 * Procedurally synthesised sound effects (Web Audio). No audio files, no licensing issues,
 * nothing to download. Fails silently when audio is unavailable.
 */
export type SoundName = 'cut' | 'place' | 'snap' | 'fit' | 'solve' | 'button' | 'tick' | 'reject' | 'pickup';

type Ctx = AudioContext;

export class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private saw: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode } | null = null;

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.sawStop();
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
        this.master.gain.value = 0.7;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1.5;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  suspend() {
    this.sawStop();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) void this.ctx.resume();
  }

  private ready(): { ctx: Ctx; out: GainNode } | null {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.master };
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

  play(name: SoundName) {
    const r = this.ready();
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
    const r = this.ready();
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
