/**
 * Lucky crate and bonus wheel prizes. Pure: the caller supplies the random source (a seeded PRNG per
 * attempt for crates), so the same attempt always opens the same crate, and the odds shown in the UI
 * are built from the same tables that are rolled here.
 */
import { BOOSTER_IDS, type BoosterId } from './ids';

export type Prize =
  | { kind: 'chips'; amount: number }
  | { kind: 'booster'; id: BoosterId }
  /** A 24 h theme rental (`itemId` is a catalog theme with a rental unlock). */
  | { kind: 'rental'; itemId: string };

/** Prize class: what a row of the odds table pays. `big` is the wheel's larger chip prize. */
export type PrizeClass = 'chips' | 'big' | 'booster' | 'rental';

export interface OddsRow {
  cls: PrizeClass;
  /** Whole percent; a table always sums to 100. */
  pct: number;
  label: string;
  range?: readonly [number, number];
}

const CRATE_CHIPS = [20, 60] as const;
const WHEEL_CHIPS = [30, 80] as const;
const WHEEL_BIG = [100, 150] as const;
const RENTAL_LABEL = 'A 24 h rental of a theme you don’t own';
const BOOSTER_LABEL = 'A random booster for your stash';
const chipsLabel = (r: readonly [number, number], pre = '') => `${pre}${r[0]}–${r[1]} wood chips`;

/** Crate odds. With no theme left to rent, that share pays chips instead (and the table says so). */
export function crateOdds(canRent: boolean): OddsRow[] {
  const rows: OddsRow[] = [
    { cls: 'chips', pct: canRent ? 60 : 70, label: chipsLabel(CRATE_CHIPS), range: CRATE_CHIPS },
    { cls: 'booster', pct: 30, label: BOOSTER_LABEL },
  ];
  if (canRent) rows.push({ cls: 'rental', pct: 10, label: RENTAL_LABEL });
  return rows;
}

export function wheelOdds(canRent: boolean): OddsRow[] {
  const rows: OddsRow[] = [
    { cls: 'chips', pct: canRent ? 45 : 55, label: chipsLabel(WHEEL_CHIPS), range: WHEEL_CHIPS },
    { cls: 'big', pct: 15, label: chipsLabel(WHEEL_BIG, 'Big haul: '), range: WHEEL_BIG },
    { cls: 'booster', pct: 30, label: BOOSTER_LABEL },
  ];
  if (canRent) rows.push({ cls: 'rental', pct: 10, label: RENTAL_LABEL });
  return rows;
}

function roll(rows: readonly OddsRow[], rng: () => number, rentable: readonly string[]): { prize: Prize; cls: PrizeClass } {
  let r = rng() * 100;
  const row = rows.find((x) => (r -= x.pct) < 0) ?? rows[0];
  if (row.cls === 'booster') return { cls: row.cls, prize: { kind: 'booster', id: BOOSTER_IDS[Math.floor(rng() * BOOSTER_IDS.length)] } };
  if (row.cls === 'rental') return { cls: row.cls, prize: { kind: 'rental', itemId: rentable[Math.floor(rng() * rentable.length)] } };
  const [lo, hi] = row.range ?? CRATE_CHIPS;
  return { cls: row.cls, prize: { kind: 'chips', amount: lo + Math.floor(rng() * (hi - lo + 1)) } };
}

/** `rentable`: theme ids that can be rented right now (empty = the rental share pays chips). */
export const rollCrate = (rng: () => number, rentable: readonly string[]): Prize => roll(crateOdds(rentable.length > 0), rng, rentable).prize;

export const rollWheel = (rng: () => number, rentable: readonly string[]) => roll(wheelOdds(rentable.length > 0), rng, rentable);

/** Slices on the wheel graphic: one per 5 % of the odds, so the picture matches the table. */
export const WHEEL_SLICES = 20;

/** Slice classes around the wheel (interleaved so neighbours differ where possible). */
export function wheelSlices(rows: readonly OddsRow[]): PrizeClass[] {
  const left = rows.map((r) => ({ cls: r.cls, n: Math.round((r.pct * WHEEL_SLICES) / 100) }));
  const out: PrizeClass[] = [];
  while (out.length < WHEEL_SLICES) {
    for (const l of left) {
      if (l.n > 0) {
        out.push(l.cls);
        l.n--;
      }
    }
  }
  return out;
}
