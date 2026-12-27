/** Persisted meta-progression state and its sanitiser (saved data is never trusted). */
import { ALL_LEVELS } from '../levels/levelRegistry';
import { CHAPTERS } from '../levels/levelTypes';
import { TOOL_INFO } from '../engine/tools';
import { clampInt, clampNum, isRecord, own } from '../util/sanitize';
import { BONUS_CHARGES, BOOSTER_IDS, HAPPY_COOLDOWN_MS, HAPPY_MS, MAX_STASH, WHEEL_LOCK_MS, type BoosterId } from '../boosters/ids';
import { ACHIEVEMENT_IDS } from './achievementIds';
import { TITLE_IDS } from './titleIds';
import { CATALOG, DEFAULT_IDS, itemById, SLOTS, type Item, type Slot } from './catalog';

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
  /** Levels whose Master Craftsman stamp goal was met (a subset of `cleared`; the goal itself is derived, see stamps.ts). */
  stamps: string[];
  /** Equipped title id ('' = none). Unlocked state is checked where it is shown (titles.ts). */
  title: string;
  /** Chapters whose boss bonus was paid (once each). */
  chapters: string[];
  /** Achievement id → date unlocked (YYYY-MM-DD). */
  achievements: Record<string, string>;
  /** Purchased item ids (defaults are always owned and not listed). */
  owned: string[];
  equipped: Record<Slot, string>;
  /** Free-hint allowance for one local calendar day: `used` of (2 + `extra`) hint unlocks. */
  hints: { day: string; used: number; extra: number };
  /** Rewarded ads watched towards a permanent `unlock: {kind:'ads'}` item. */
  adWatches: Record<string, number>;
  /** Rented item id → expiry (epoch ms). Only unexpired entries are kept. */
  rentals: Record<string, number>;
  /** Personalised-ads preference (default off; a real consent form belongs to a CMP/UMP). */
  adsConsent: boolean;
  /** Workshop tools the player has used at least once (drives the "New" badge and tool coaching). */
  tools: string[];
  /** Side-track unlock tiers the player has already looked at (see `ProgressManager.newTracks`). */
  seen: { logs: number; workshop: number };
  /** Booster stash (from crates and the wheel), used from the in-level Boost button. */
  boosters: Record<BoosterId, number>;
  /** Bonus wheel: charges so far (a spin happens on the last one) and when it can be charged again (epoch ms). */
  wheel: { charges: number; readyAt: number };
  /** Happy Hour: charges so far, when double chips end, and when it can be charged again (epoch ms). */
  happy: { charges: number; until: number; readyAt: number };
}

/** Rentals never outlast this, whatever the saved data says (guards clock edits / corrupt data). */
export const MAX_RENTAL_MS = 48 * 3_600_000;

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
    stamps: [],
    title: '',
    chapters: [],
    achievements: {},
    owned: [],
    equipped: { ...DEFAULT_IDS },
    hints: { day: '', used: 0, extra: 0 },
    adWatches: {},
    rentals: {},
    adsConsent: false,
    tools: [],
    seen: { logs: 0, workshop: 0 },
    boosters: { laser: 0, xray: 0, shield: 0, golden: 0 },
    wheel: { charges: 0, readyAt: 0 },
    happy: { charges: 0, until: 0, readyAt: 0 },
  };
}

const int = (v: unknown, max = MAX): number => clampInt(v, 0, max, 0);

/** Known ids only, deduplicated; non-arrays give []. */
function idList(v: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && known.has(x)))];
}

const LEVEL_IDS: ReadonlySet<string> = new Set(ALL_LEVELS.map((l) => l.id));
/** Items that can be owned permanently: bought with chips or earned by watching ads. */
const OWNABLE_IDS: ReadonlySet<string> = new Set(CATALOG.filter((i) => i.price > 0 || i.unlock?.kind === 'ads').map((i) => i.id));
const AD_IDS: ReadonlySet<string> = new Set(CATALOG.filter((i) => i.unlock?.kind === 'ads').map((i) => i.id));
const RENTAL_IDS: ReadonlySet<string> = new Set(CATALOG.filter((i) => i.unlock?.kind === 'rental').map((i) => i.id));
const CHAPTER_IDS: ReadonlySet<string> = new Set(CHAPTERS.map((c) => c.id));
const KNOWN_TITLES: ReadonlySet<string> = new Set(TITLE_IDS);
const KNOWN_ACHIEVEMENTS: ReadonlySet<string> = new Set(ACHIEVEMENT_IDS);
const TOOL_IDS: ReadonlySet<string> = new Set(Object.keys(TOOL_INFO));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate the untrusted `meta` section. Saves from before meta existed (`raw` missing or of
 * another version) start with defaults, treating already completed levels as paid out so
 * existing players get no one-off windfall for old clears.
 */
export function sanitizeMeta(raw: unknown, completed: string[], now = Date.now()): MetaState {
  if (!isRecord(raw) || own(raw, 'v') !== 1) return emptyMeta(completed);
  const cleared = idList(own(raw, 'cleared'), LEVEL_IDS);
  const owned = idList(own(raw, 'owned'), OWNABLE_IDS);
  const stats = own(raw, 'stats');
  const st = isRecord(stats) ? stats : {};
  const achievements: Record<string, string> = Object.create(null);
  const rawAch = own(raw, 'achievements');
  if (isRecord(rawAch)) {
    for (const id of Object.keys(rawAch)) {
      const d = rawAch[id];
      if (KNOWN_ACHIEVEMENTS.has(id) && typeof d === 'string' && DATE.test(d)) achievements[id] = d;
    }
  }
  const rentals: Record<string, number> = Object.create(null);
  const rawRent = own(raw, 'rentals');
  if (isRecord(rawRent)) {
    for (const id of Object.keys(rawRent)) {
      const t = rawRent[id];
      if (RENTAL_IDS.has(id) && typeof t === 'number' && Number.isFinite(t) && t > now) rentals[id] = Math.min(t, now + MAX_RENTAL_MS);
    }
  }
  const adWatches: Record<string, number> = Object.create(null);
  const rawWatch = own(raw, 'adWatches');
  if (isRecord(rawWatch)) {
    for (const id of Object.keys(rawWatch)) {
      const n = int(rawWatch[id], 99);
      if (AD_IDS.has(id) && n > 0) adWatches[id] = n;
    }
  }
  const rawHints = own(raw, 'hints');
  const h = isRecord(rawHints) ? rawHints : {};
  const day = own(h, 'day');
  const equipped = { ...DEFAULT_IDS };
  const rawEq = own(raw, 'equipped');
  if (isRecord(rawEq)) {
    for (const { slot } of SLOTS) {
      const id = own(rawEq, slot);
      const item = typeof id === 'string' ? itemById(id) : undefined;
      if (item && item.slot === slot && (isDefault(item) || owned.includes(item.id) || item.id in rentals)) equipped[slot] = item.id;
    }
  }
  const rawSeen = own(raw, 'seen');
  const sn = isRecord(rawSeen) ? rawSeen : {};
  const title = own(raw, 'title');
  const streak = int(own(raw, 'streak'), 1e6);
  const stash = own(raw, 'boosters');
  const boosters = emptyMeta().boosters;
  if (isRecord(stash)) for (const id of BOOSTER_IDS) boosters[id] = int(own(stash, id), MAX_STASH);
  const rawWheel = own(raw, 'wheel');
  const wh = isRecord(rawWheel) ? rawWheel : {};
  const rawHappy = own(raw, 'happy');
  const hp = isRecord(rawHappy) ? rawHappy : {};
  // Timestamps can never lie further ahead than the longest wait/boost; a clock edited forward then back cannot lock a feature for days.
  const stamp = (v: unknown, ahead: number) => clampNum(v, 0, now + ahead, 0);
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
    stamps: idList(own(raw, 'stamps'), new Set(cleared)),
    title: typeof title === 'string' && KNOWN_TITLES.has(title) ? title : '',
    chapters: idList(own(raw, 'chapters'), CHAPTER_IDS),
    achievements,
    owned,
    equipped,
    hints: { day: typeof day === 'string' && DATE.test(day) ? day : '', used: int(own(h, 'used'), 1000), extra: int(own(h, 'extra'), 1000) },
    adWatches,
    rentals,
    adsConsent: own(raw, 'adsConsent') === true,
    tools: idList(own(raw, 'tools'), TOOL_IDS),
    seen: { logs: int(own(sn, 'logs'), 99), workshop: int(own(sn, 'workshop'), 99) },
    boosters,
    wheel: { charges: int(own(wh, 'charges'), BONUS_CHARGES - 1), readyAt: stamp(own(wh, 'readyAt'), WHEEL_LOCK_MS) },
    happy: { charges: int(own(hp, 'charges'), BONUS_CHARGES - 1), until: stamp(own(hp, 'until'), HAPPY_MS), readyAt: stamp(own(hp, 'readyAt'), HAPPY_COOLDOWN_MS) },
  };
}

/** Always-owned items: free and not behind an ad/rental unlock. */
export const isDefault = (item: Item): boolean => item.price === 0 && !item.unlock;
