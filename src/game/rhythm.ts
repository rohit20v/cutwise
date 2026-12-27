/** Default on-beat tolerance: generous, because touch + output latency are real. */
export const BEAT_WINDOW_MS = 90;

/** Is `phase` (0..1 within a beat) within ±`windowMs` of a beat boundary at `bpm`? */
export function onBeat(phase: number, windowMs: number, bpm: number): boolean {
  if (!(bpm > 0) || !Number.isFinite(phase)) return false;
  const beatMs = 60000 / bpm;
  const p = phase - Math.floor(phase);
  return Math.min(p, 1 - p) * beatMs <= windowMs;
}

/** Consecutive on-beat cuts. */
export class RhythmStreak {
  private n = 0;

  get count(): number {
    return this.n;
  }

  /** Record a cut; returns the new streak (0 after a miss). */
  record(hit: boolean): number {
    this.n = hit ? this.n + 1 : 0;
    return this.n;
  }

  reset() {
    this.n = 0;
  }
}
