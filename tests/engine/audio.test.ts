import { describe, expect, it } from 'vitest';
import { AudioManager, pentatonicFreq, type SoundName } from '../../src/game/audio/AudioManager';

describe('pentatonicFreq', () => {
  it('climbs a pentatonic scale from C5', () => {
    const semis = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((s) => Math.round(12 * Math.log2(pentatonicFreq(s) / pentatonicFreq(0))));
    expect(semis).toEqual([0, 2, 4, 7, 9, 12, 14, 16, 19]);
  });
  it('caps after 8 steps and tolerates junk', () => {
    expect(pentatonicFreq(8)).toBe(pentatonicFreq(40));
    expect(pentatonicFreq(-3)).toBe(pentatonicFreq(0));
    expect(pentatonicFreq(NaN)).toBe(pentatonicFreq(0));
    expect(pentatonicFreq()).toBeCloseTo(523.25, 2);
  });
});

describe('AudioManager without Web Audio', () => {
  it('degrades silently', () => {
    const a = new AudioManager();
    const names: SoundName[] = ['cut', 'perfect', 'star', 'coin', 'streak', 'achievement', 'rankup', 'countdown', 'fail', 'jigsaw', 'chisel', 'glue', 'solve'];
    expect(() => {
      a.unlock();
      for (const n of names) a.play(n, { step: 3 });
      a.setMusicIntensity(1);
      a.setMusicIntensity(NaN);
      a.setVolumes({ music: 0, master: 0.5 });
      a.setMusicTrack('dusk');
      a.sawStart();
      a.sawStop();
      a.suspend();
      a.resume(true);
    }).not.toThrow();
  });
});
