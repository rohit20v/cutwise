import { describe, expect, it } from 'vitest';
import { onBeat, RhythmStreak } from '../src/game/rhythm';

describe('onBeat', () => {
  it('accepts phases near either side of a beat', () => {
    expect(onBeat(0, 90, 72)).toBe(true);
    expect(onBeat(0.05, 90, 72)).toBe(true); // 41 ms
    expect(onBeat(0.97, 90, 72)).toBe(true);
  });
  it('rejects mid-beat', () => {
    expect(onBeat(0.5, 90, 72)).toBe(false);
    expect(onBeat(0.25, 90, 64)).toBe(false);
  });
  it('window scales with tempo', () => {
    // 72 bpm: beat = 833 ms; 0.11 → 92 ms (out), 0.1 → 83 ms (in)
    expect(onBeat(0.11, 90, 72)).toBe(false);
    expect(onBeat(0.1, 90, 72)).toBe(true);
    expect(onBeat(0.1, 90, 64)).toBe(false); // 94 ms at 64 bpm
  });
  it('is safe for bad input', () => {
    expect(onBeat(NaN, 90, 72)).toBe(false);
    expect(onBeat(0, 90, 0)).toBe(false);
    expect(onBeat(1.02, 90, 72)).toBe(true);
  });
});

describe('RhythmStreak', () => {
  it('counts consecutive hits and resets on a miss', () => {
    const s = new RhythmStreak();
    expect(s.record(true)).toBe(1);
    expect(s.record(true)).toBe(2);
    expect(s.record(false)).toBe(0);
    expect(s.record(true)).toBe(1);
    s.reset();
    expect(s.count).toBe(0);
  });
});
