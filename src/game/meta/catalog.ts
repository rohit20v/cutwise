/** Shop catalogue as data: wood species, saw blades, bench mats and sawdust palettes. */
import type { Equipped } from './cosmetics';
import type { WoodSpecies } from '../rendering/woodTextures';
import { THEME_ITEMS } from '../themes/items';

export type Slot = 'wood' | 'blade' | 'bench' | 'dust' | 'theme';

/**
 * How a non-chip item unlocks (contract — the ads pass implements it):
 * - 'ads': owned forever after watching `watches` rewarded ads (progress is kept).
 * - 'rental': one rewarded ad unlocks it for `hours`, then it expires.
 */
export type Unlock = { kind: 'ads'; watches: number } | { kind: 'rental'; hours: number };

interface Base {
  id: string;
  name: string;
  /** Wood chips. 0 = always owned. */
  price: number;
  /** Workshop rank needed to buy. */
  rank: number;
  /** Ad-based unlock instead of (or in addition to) chips. */
  unlock?: Unlock;
}

export type Item = Base &
  (
    | { slot: 'wood'; species: WoodSpecies | null }
    | { slot: 'blade'; look: Equipped['blade'] }
    | { slot: 'bench'; look: Equipped['bench'] }
    | { slot: 'dust'; look: number[] }
    | { slot: 'theme'; theme: string }
  );

export const SLOTS: readonly { slot: Slot; title: string }[] = [
  { slot: 'wood', title: 'Wood species' },
  { slot: 'blade', title: 'Saw blades' },
  { slot: 'bench', title: 'Bench mats' },
  { slot: 'dust', title: 'Sawdust' },
  { slot: 'theme', title: 'Themes' },
];

export const CATALOG: readonly Item[] = [
  { id: 'level', slot: 'wood', name: 'Level’s own wood', price: 0, rank: 1, species: null },
  { id: 'cherry', slot: 'wood', name: 'Cherry', price: 60, rank: 1, species: 'cherry' },
  { id: 'maple', slot: 'wood', name: 'Maple', price: 60, rank: 1, species: 'maple' },
  { id: 'ash', slot: 'wood', name: 'Ash', price: 90, rank: 2, species: 'ash' },
  { id: 'padauk', slot: 'wood', name: 'Padauk', price: 140, rank: 4, species: 'padauk' },
  { id: 'zebrawood', slot: 'wood', name: 'Zebrawood', price: 200, rank: 6, species: 'zebrawood' },
  { id: 'ebony', slot: 'wood', name: 'Ebony', price: 280, rank: 8, species: 'ebony' },

  { id: 'steel', slot: 'blade', name: 'Steel', price: 0, rank: 1, look: { body: 0xc9ccd1, rim: 0xdfe2e6, hub: 0xd98245 } },
  { id: 'brass', slot: 'blade', name: 'Brass', price: 70, rank: 1, look: { body: 0xc9a45a, rim: 0xe3c982, hub: 0x5a3f1e } },
  { id: 'blued', slot: 'blade', name: 'Blued steel', price: 100, rank: 3, look: { body: 0x6f86a6, rim: 0x98add0, hub: 0xe3b26a } },
  { id: 'copper', slot: 'blade', name: 'Copper', price: 130, rank: 5, look: { body: 0xc27a56, rim: 0xe6a07c, hub: 0xf3efe6 } },
  { id: 'oxide', slot: 'blade', name: 'Black oxide', price: 200, rank: 7, look: { body: 0x4a4d54, rim: 0x7c808a, hub: 0xec9a5f } },

  { id: 'charcoal', slot: 'bench', name: 'Charcoal', price: 0, rank: 1, look: { surface: 0x2a2b27, grid: 0xf3efe6 } },
  { id: 'green', slot: 'bench', name: 'Cutting-mat green', price: 50, rank: 1, look: { surface: 0x22352a, grid: 0xe6efe0 } },
  { id: 'ink', slot: 'bench', name: 'Ink blue', price: 60, rank: 2, look: { surface: 0x222a39, grid: 0xe4eaf5 } },
  { id: 'felt', slot: 'bench', name: 'Burgundy felt', price: 80, rank: 4, look: { surface: 0x3a2326, grid: 0xf3e6e3 } },
  { id: 'kraft', slot: 'bench', name: 'Kraft paper', price: 150, rank: 6, look: { surface: 0xcdbf9f, grid: 0x2a2b27 } },

  { id: 'sawdust', slot: 'dust', name: 'Sawdust', price: 0, rank: 1, look: [0xe9cf9f, 0xd9b47c, 0xf3e2bf, 0xc89a5f] },
  { id: 'pale', slot: 'dust', name: 'Maple pale', price: 30, rank: 1, look: [0xf2e6c8, 0xe6d3a8, 0xfaf1dc, 0xdcc794] },
  { id: 'rose', slot: 'dust', name: 'Cherry rose', price: 40, rank: 2, look: [0xd9967a, 0xc07858, 0xeab79f, 0xa8604a] },
  { id: 'ember', slot: 'dust', name: 'Padauk ember', price: 60, rank: 4, look: [0xe0703c, 0xc2542a, 0xf0a070, 0xa8421f] },
  { id: 'greyash', slot: 'dust', name: 'Ash grey', price: 40, rank: 3, look: [0xc4c2bb, 0xa9a79f, 0xdedcd4, 0x8f8d86] },

  ...THEME_ITEMS,
];

/** Default (always owned) item id per slot. */
export const DEFAULT_IDS: Record<Slot, string> = { wood: 'level', blade: 'steel', bench: 'charcoal', dust: 'sawdust', theme: 'workshop' };

const byId = new Map(CATALOG.map((i) => [i.id, i]));
export const itemById = (id: string): Item | undefined => byId.get(id);

/** Species the shop sells (excludes the "level’s own wood" default). */
export const SHOP_SPECIES = CATALOG.filter((i) => i.slot === 'wood' && i.species).map((i) => i.id);
