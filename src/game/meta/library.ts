/** Wood library: species cards, short facts, and tiny cached texture swatches. */
import { ALL_LEVELS } from '../levels/levelRegistry';
import type { Material } from '../levels/levelTypes';
import { generateWoodCanvas, type TextureKey } from '../rendering/woodTextures';
import { isOwned } from './shop';
import type { MetaState } from './state';

export interface Species {
  /** Texture key; also the shop item id for shop species. */
  id: Exclude<TextureKey, 'log'>;
  name: string;
  fact: string;
  /** Sold in the shop (otherwise a level material, known once met in play). */
  shop: boolean;
}

export const SPECIES: readonly Species[] = [
  { id: 'oak', name: 'Oak', shop: false, fact: 'Quartersawn oak shows a shimmering “ray fleck”, the cut faces of the tree’s medullary rays.' },
  { id: 'walnut', name: 'Walnut', shop: false, fact: 'Black walnut is a classic furniture and gunstock wood, prized for its deep chocolate heartwood.' },
  { id: 'pine', name: 'Pine', shop: false, fact: 'Pine is a softwood that grows quickly and cuts easily. Its resin gives it a distinctive smell.' },
  { id: 'cherry', name: 'Cherry', shop: true, fact: 'Cherry heartwood slowly darkens to a richer red-brown as it is exposed to light.' },
  { id: 'maple', name: 'Maple', shop: true, fact: 'Hard maple is dense and fine-grained, a usual choice for butcher blocks and gym floors.' },
  { id: 'ash', name: 'Ash', shop: true, fact: 'Ash is tough and shock-resistant, which is why it has long been used for bats and tool handles.' },
  { id: 'padauk', name: 'Padauk', shop: true, fact: 'Padauk is bright orange-red when freshly cut and mellows to a deep brown over the years.' },
  { id: 'zebrawood', name: 'Zebrawood', shop: true, fact: 'Zebrawood, from West and Central Africa, is known for bold dark stripes on a pale golden ground.' },
  { id: 'ebony', name: 'Ebony', shop: true, fact: 'True ebony heartwood is so dense that it sinks in water.' },
];

export type SpeciesState = 'equipped' | 'owned' | 'met' | 'locked';

const MATERIAL_BY_LEVEL = new Map<string, Material>(ALL_LEVELS.map((l) => [l.id, l.plank.material]));

/** State of a species card. Level woods are "met" once a level using them is cleared. */
export function speciesState(s: Species, meta: MetaState): SpeciesState {
  if (s.shop) return meta.equipped.wood === s.id ? 'equipped' : isOwned(meta, s.id) ? 'owned' : 'locked';
  return meta.cleared.some((id) => MATERIAL_BY_LEVEL.get(id) === s.id) ? 'met' : 'locked';
}

const swatches = new Map<string, string>();

/** Small texture swatch as a data URL, generated once per species. */
export function swatch(id: TextureKey): string {
  let url = swatches.get(id);
  if (url === undefined) {
    try {
      url = generateWoodCanvas(id, 128, 40).toDataURL('image/jpeg', 0.82);
    } catch {
      url = '';
    }
    swatches.set(id, url);
  }
  return url;
}
