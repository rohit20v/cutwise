import { describe, expect, it } from 'vitest';
import { BASS_PCS, composition, MUSIC, SCALE_PCS } from '../../src/game/audio/music';

const notes = composition();
const pc = (m: number) => ((m % 12) + 12) % 12;

describe('music composition', () => {
  it('length matches bpm and bars', () => {
    expect(MUSIC.seconds).toBeCloseTo((MUSIC.bars * 4 * 60) / MUSIC.bpm, 9);
  });
  it('all notes start inside the loop', () => {
    for (const n of notes) {
      expect(n.time).toBeGreaterThanOrEqual(0);
      expect(n.time).toBeLessThan(MUSIC.seconds);
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
    }
  });
  it('melody stays in the pentatonic scale, bass on chord tones', () => {
    for (const n of notes.filter((x) => x.voice === 'marimba')) expect(SCALE_PCS).toContain(pc(n.pitch));
    for (const n of notes.filter((x) => x.voice === 'bass')) expect(BASS_PCS).toContain(pc(n.pitch));
  });
  it('second half is a variation of the first, not a copy', () => {
    const half = MUSIC.seconds / 2;
    const m = notes.filter((n) => n.voice === 'marimba');
    const a = m.filter((n) => n.time < half).map((n) => `${(n.time).toFixed(3)}:${n.pitch}`);
    const b = m.filter((n) => n.time >= half).map((n) => `${(n.time - half).toFixed(3)}:${n.pitch}`);
    expect(b).not.toEqual(a);
    const shared = b.filter((x) => a.includes(x)).length;
    expect(shared / b.length).toBeGreaterThan(0.4); // still recognisably the same tune
  });
  it('polyphony stays small', () => {
    let max = 0;
    for (const n of notes) {
      const t = n.time + 1e-6;
      max = Math.max(max, notes.filter((o) => o.time <= t && o.time + o.duration > t).length);
    }
    expect(max).toBeLessThanOrEqual(6);
  });
  it('is deterministic', () => {
    expect(composition()).toEqual(composition());
  });
});
