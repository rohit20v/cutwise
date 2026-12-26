import { describe, expect, it } from 'vitest';
import {
  chordAt,
  chordPcs,
  composition,
  pitchClass,
  progression,
  SCALE_PCS,
  stemOf,
  TRACKS,
  type TrackId,
} from '../../src/game/audio/music';

const IDS: TrackId[] = ['sawdust', 'dusk'];

describe('music tracks', () => {
  it('has both tracks with names and blurbs', () => {
    expect(Object.keys(TRACKS).sort()).toEqual(['dusk', 'sawdust']);
    for (const id of IDS) {
      expect(TRACKS[id].name.length).toBeGreaterThan(0);
      expect(TRACKS[id].blurb.length).toBeGreaterThan(0);
    }
  });
});

describe.each(IDS)('%s composition', (id) => {
  const track = TRACKS[id];
  const notes = composition(id);
  const half = track.seconds / 2;

  it('length matches bpm and bars', () => {
    expect(track.bars).toBe(16);
    expect(track.seconds).toBeCloseTo((track.bars * 4 * 60) / track.bpm, 9);
  });

  it('all notes start inside the loop and are well-formed', () => {
    expect(notes.length).toBeGreaterThan(40);
    for (const n of notes) {
      expect(n.time).toBeGreaterThanOrEqual(0);
      expect(n.time).toBeLessThan(track.seconds);
      expect(n.duration).toBeGreaterThan(0);
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
    }
  });

  it('progression covers the loop exactly and returns to bar 1 via a G chord', () => {
    const prog = progression(id);
    let beat = 0;
    for (const c of prog) {
      expect(c.beat).toBeCloseTo(beat, 9);
      beat += c.beats;
    }
    expect(beat).toBe(track.bars * 4);
    expect(prog[0].name.startsWith('C')).toBe(true);
    expect(pitchClass(prog[prog.length - 1].root)).toBe(7); // V → I across the loop seam
  });

  it('harmony notes are tones of the chord sounding at that time', () => {
    for (const n of notes.filter((x) => x.voice === 'keys' || x.voice === 'pad')) {
      expect(chordPcs(chordAt(id, n.time))).toContain(pitchClass(n.pitch));
    }
    for (const n of notes.filter((x) => x.voice === 'bass')) {
      expect(pitchClass(n.pitch)).toBe(pitchClass(chordAt(id, n.time).root));
    }
  });

  it('melody stays in the scale and in a comfortable register', () => {
    const mel = notes.filter((x) => x.voice === 'lead' || x.voice === 'kalimba');
    expect(mel.length).toBeGreaterThan(20);
    for (const n of mel) {
      expect(SCALE_PCS[id]).toContain(pitchClass(n.pitch));
      expect(n.pitch).toBeGreaterThanOrEqual(60);
      expect(n.pitch).toBeLessThanOrEqual(90);
    }
  });

  it('melody notes off the pentatonic scale are chord tones', () => {
    for (const n of notes.filter((x) => x.voice === 'lead')) {
      if ([0, 2, 4, 7, 9].includes(pitchClass(n.pitch))) continue;
      expect(chordPcs(chordAt(id, n.time))).toContain(pitchClass(n.pitch));
    }
  });

  it('second half varies the first rather than copying it', () => {
    const mel = notes.filter((x) => x.voice === 'lead' || x.voice === 'kalimba');
    const key = (n: { time: number; pitch: number }, off: number) => `${Math.round((n.time - off) * 8)}:${n.pitch}`;
    const a = mel.filter((n) => n.time < half).map((n) => key(n, 0));
    const b = mel.filter((n) => n.time >= half).map((n) => key(n, half));
    expect(b).not.toEqual(a);
    const shared = b.filter((x) => a.includes(x)).length;
    expect(shared / b.length).toBeGreaterThan(0.2); // still recognisably the same tune
    expect(shared / b.length).toBeLessThan(0.9);
  });

  it('is sparse: melody leaves space', () => {
    const mel = notes.filter((x) => x.voice === 'lead' || x.voice === 'kalimba');
    expect(mel.length / track.bars).toBeLessThanOrEqual(5);
  });

  it('polyphony stays bounded', () => {
    let max = 0;
    for (const n of notes) {
      const t = n.time + 1e-6;
      max = Math.max(max, notes.filter((o) => o.time <= t && o.time + o.duration > t).length);
    }
    expect(max).toBeLessThanOrEqual(id === 'sawdust' ? 8 : 10);
  });

  it('splits into base and lead stems covering every note exactly once', () => {
    const lead = notes.filter((n) => stemOf(n.voice) === 'lead');
    const base = notes.filter((n) => stemOf(n.voice) === 'base');
    expect(lead.length + base.length).toBe(notes.length);
    expect(lead.length).toBeGreaterThan(20);
    expect(lead.every((n) => n.voice === 'lead' || n.voice === 'kalimba')).toBe(true);
    expect(base.some((n) => n.voice === 'lead' || n.voice === 'kalimba')).toBe(false);
  });

  it('is deterministic', () => {
    expect(composition(id)).toEqual(composition(id));
  });
});

it('the two tracks differ in tempo and material', () => {
  expect(TRACKS.sawdust.bpm).not.toBe(TRACKS.dusk.bpm);
  expect(composition('sawdust').some((n) => n.voice === 'kalimba')).toBe(false);
  expect(composition('dusk').some((n) => n.voice === 'keys' || n.voice === 'bass')).toBe(false);
});
