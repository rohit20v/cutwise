import type { LevelDef } from './levelTypes';
import { basicsLevels } from './levels/basics';
import { geometryLevels } from './levels/geometry';
import { efficiencyLevels } from './levels/efficiency';
import { advancedLevels } from './levels/advanced';
import { craftsmanLevels } from './levels/craftsman';
import { breatherLevels } from './levels/breather';
import { masterLevels } from './levels/master';
import { logLevels } from './levels/logs';
import { workshopLevels } from './levels/workshop';
import { chapter5Levels } from './levels/chapter5';
import { chapter6Levels } from './levels/chapter6';
import { chapter7Levels } from './levels/chapter7';
import { chapter8Levels } from './levels/chapter8';
import { chapter9Levels } from './levels/chapter9';
import { chapter10Levels } from './levels/chapter10';
import { chapter11Levels } from './levels/chapter11';
import { chapter12Levels } from './levels/chapter12';
import { chapter13Levels } from './levels/chapter13';

/**
 * The full level data: a lazy chunk (see loadLevels.ts). Main-chunk code reads levelIndex.ts instead.
 */
const byId = new Map<string, LevelDef>(
  [...basicsLevels, ...geometryLevels, ...efficiencyLevels, ...advancedLevels].map((l) => [l.id, l]),
);

/** Original 18 levels, ordered by difficulty (campaign slots 1–18). */
const OPENING = [
  'first-cut', 'stack', 'turn', 'slant', 'three-strips', 'triangle', 'long-way-round', 'lean-to', 'cross', 'house',
  'trapezoid', 'offcut', 'staircase', 'diamond', 'fold', 'hexagon', 'chevron', 'sawtooth',
].map((id) => byId.get(id)!);

/**
 * Campaign order. Levels unlock sequentially.
 *   1–20 rising · 21–25 breather · 26–40 rising to the finale · 41–43 tool intro (easier) · 44–60 rising
 *   61+: one new idea per chapter — each opens easier and climbs to its boss
 */
export const LEVELS: readonly LevelDef[] = [
  ...OPENING,
  ...craftsmanLevels.slice(0, 2), // 19–20: first peak
  ...breatherLevels, // 21–25
  ...craftsmanLevels.slice(2), // 26–32
  ...masterLevels, // 33–40
  ...chapter5Levels, // 41–50: the tools
  ...chapter6Levels, // 51–60: wood rules
  ...chapter7Levels, // 61–70
  ...chapter8Levels, // 71–80
  ...chapter9Levels, // 81–90
  ...chapter10Levels, // 91–100
  ...chapter11Levels, // 101–110
  ...chapter12Levels, // 111–120
  ...chapter13Levels, // 121–130
];

/** Round-log side track, in order. */
export const LOG_LEVELS: readonly LevelDef[] = logLevels;

/** Workshop-rules side track (special tools and wood rules), in order. */
export const WORKSHOP_LEVELS: readonly LevelDef[] = workshopLevels;

/** Every level in the game (main campaign first). */
export const ALL_LEVELS: readonly LevelDef[] = [...LEVELS, ...LOG_LEVELS, ...WORKSHOP_LEVELS];

export function getLevel(id: string): LevelDef | undefined {
  return ALL_LEVELS.find((l) => l.id === id);
}
