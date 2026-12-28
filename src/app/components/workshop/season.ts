/** Seasonal My Workshop: pure calendar rules. Northern hemisphere, meteorological seasons, local time. */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

export interface SceneTime {
  season: Season;
  /** Dec 20 to Jan 2. */
  garland: boolean;
  /** Oct 25 to Oct 31. */
  pumpkins: boolean;
  /** Local hour 19 to 5. */
  evening: boolean;
}

export function seasonFor(d: Date): Season {
  const m = d.getMonth(); // 0 = Jan
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

export function sceneTime(d: Date): SceneTime {
  const m = d.getMonth();
  const day = d.getDate();
  const h = d.getHours();
  return {
    season: seasonFor(d),
    garland: (m === 11 && day >= 20) || (m === 0 && day <= 2),
    pumpkins: m === 9 && day >= 25,
    evening: h >= 19 || h < 6,
  };
}
