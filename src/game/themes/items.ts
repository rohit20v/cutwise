/**
 * Theme shop items. Only the default theme has price 0 (shop.ts treats price 0 as always owned), so ad/rental
 * themes carry the chip price that owns them forever as an alternative to the `unlock` route.
 */
import type { Item } from '../meta/catalog';

export const THEME_ITEMS: Item[] = [
  { id: 'workshop', slot: 'theme', name: 'Workshop', price: 0, rank: 1, theme: 'workshop' },
  { id: 'nordic', slot: 'theme', name: 'Nordic birch', price: 150, rank: 2, theme: 'nordic' },
  { id: 'forest', slot: 'theme', name: 'Forest cabin', price: 250, rank: 5, theme: 'forest' },
  { id: 'kyoto', slot: 'theme', name: 'Kyoto ink', price: 300, rank: 1, theme: 'kyoto', unlock: { kind: 'ads', watches: 3 } },
  { id: 'inkpop', slot: 'theme', name: 'Ink & halftone', price: 400, rank: 1, theme: 'inkpop', unlock: { kind: 'rental', hours: 24 } },
  { id: 'arcade', slot: 'theme', name: 'Synth arcade', price: 350, rank: 1, theme: 'arcade', unlock: { kind: 'rental', hours: 24 } },
];
