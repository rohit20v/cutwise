/** Booster ids and the economy constants. Tiny on purpose: the meta sanitiser (initial bundle) imports it. */
export const BOOSTER_IDS = ['laser', 'xray', 'shield', 'golden'] as const;
export type BoosterId = (typeof BOOSTER_IDS)[number];

/** Wheel and Happy Hour both take this many charges (one rewarded ad or chip payment each). */
export const BONUS_CHARGES = 3;
export const HOUR_MS = 3_600_000;
/** Wheel: locked this long after a spin. */
export const WHEEL_LOCK_MS = HOUR_MS;
/** Happy Hour: double chips for this long... */
export const HAPPY_MS = 30 * 60_000;
/** ...and it can be charged again this long after it was activated. */
export const HAPPY_COOLDOWN_MS = HOUR_MS;
/** Chip rentals from crates and the wheel. */
export const PRIZE_RENTAL_MS = 24 * HOUR_MS;
export const MAX_STASH = 99;

/** Wood chips charged when no rewarded ad is available (or the player prefers chips). */
export const PRICES = {
  boost: 30,
  secondChance: 25,
  crate: 40,
  streak: 30,
  wheelCharge: 20,
  happyCharge: 15,
} as const;

/** Time added by a Second Chance. */
export const SECOND_CHANCE_MS = 15_000;
/** Chip multiplier ceiling when Golden Saw (×2) and Happy Hour (×2) overlap. */
export const MAX_CHIP_MULT = 3;
