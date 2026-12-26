/** Persisted meta-progression state and its sanitiser (saved data is never trusted). */
import { ALL_LEVELS } from '../levels/levelRegistry';
import { ACHIEVEMENTS } from './achievements';
import { CATALOG, DEFAULT_IDS, itemById, SLOTS, type Slot } from './catalog';

export interface MetaState {
  v: 1;
  /** Spendable wood chips. */
  chips: number;
  xp: number;
  /** Lifetime chips earned (never decreases). */
  earned: number;
  /** Consecutive 3-star first clears. */
  streak: number;
  bestStreak: number;
  stats: { zeroWaste: number; underPar: number; commissions: number };
  /** Campaign/log levels that already paid their first-clear reward. */
  cleared: string[];
  /** Subset of `cleared` that was first cleared without hints. */
  unaided: string[];
  /** Achievement id → date unlocked (YYYY-MM-DD). */
  achievements: Record<string, string>;
  /** Purchased item ids (defaults are always owned and not listed). */
  owned: string[];
  equipped: Record<Slot, string>;
}

const MAX = 1e9;

export function emptyMeta(cleared: string[] = []): MetaState {
  return {
    v: 1,
    chips: 0,
    xp: 0,
    earned: 0,
    streak: 0,
    bestStreak: 0,
    stats: { zeroWaste: 0, underPar: 0, commissions: 0 },
    cleared,
    unaided: [],
    achievements: {},
    owned: [],
    equipped: { ...DEFAULT_IDS },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const int = (v: unknown, max = MAX): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v))) : 0);

/** Known ids only, deduplicated; non-arrays give []. */
function idList(v: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && known.has(x)))];
}

const LEVEL_IDS: ReadonlySet<string> = new Set(ALL_LEVELS.map((l) => l.id));
const PAID_IDS: ReadonlySet<string> = new Set(CATALOG.filter((i) => i.price > 0).map((i) => i.id));
const ACHIEVEMENT_IDS: ReadonlySet<string> = new Set(ACHIEVEMENTS.map((a) => a.id));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate the untrusted `meta` section. Saves from before meta existed (`raw` missing or of
 * another version) start with defaults, treating already completed levels as paid out so
 * existing players get no one-off windfall for old clears.
 */
export function sanitizeMeta(raw: unknown, completed: string[]): MetaState {
  if (!isRecord(raw) || own(raw, 'v') !== 1) return emptyMeta(completed);
  const cleared = idList(own(raw, 'cleared'), LEVEL_IDS);
  const owned = idList(own(raw, 'owned'), PAID_IDS);
  const stats = own(raw, 'stats');
  const st = isRecord(stats) ? stats : {};
  const achievements: Record<string, string> = Object.create(null);
  const rawAch = own(raw, 'achievements');
  if (isRecord(rawAch)) {
    for (const id of Object.keys(rawAch)) {
      const d = rawAch[id];
      if (ACHIEVEMENT_IDS.has(id) && typeof d === 'string' && DATE.test(d)) achievements[id] = d;
    }
  }
  const equipped = { ...DEFAULT_IDS };
  const rawEq = own(raw, 'equipped');
  if (isRecord(rawEq)) {
    for (const { slot } of SLOTS) {
      const id = own(rawEq, slot);
      const item = typeof id === 'string' ? itemById(id) : undefined;
      if (item && item.slot === slot && (item.price === 0 || owned.includes(item.id))) equipped[slot] = item.id;
    }
  }
  const streak = int(own(raw, 'streak'), 1e6);
  return {
    v: 1,
    chips: int(own(raw, 'chips')),
    xp: int(own(raw, 'xp')),
    earned: int(own(raw, 'earned')),
    streak,
    bestStreak: Math.max(streak, int(own(raw, 'bestStreak'), 1e6)),
    stats: { zeroWaste: int(own(st, 'zeroWaste')), underPar: int(own(st, 'underPar')), commissions: int(own(st, 'commissions')) },
    cleared,
    unaided: idList(own(raw, 'unaided'), new Set(cleared)),
    achievements,
    owned,
    equipped,
  };
}
