/**
 * Equipped cosmetics, read by the renderer. CONTRACT: the shop, ownership and persistence live
 * in meta/shop.ts and ProgressManager; defaults equal the original look.
 */
import type { Material } from '../levels/levelTypes';
import { progress } from '../progression/ProgressManager';
import type { TextureKey } from '../rendering/woodTextures';
import { DEFAULT_IDS, itemById, type Item, type Slot } from './catalog';

export interface Equipped {
  /** Workbench surface and grid line colours. */
  bench: { surface: number; grid: number };
  /** Saw blade colours. */
  blade: { body: number; rim: number; hub: number };
  /** Sawdust particle palette. */
  dust: number[];
}

/** The item for `id` if it belongs to `slot`, else the slot's default. */
function pick<K extends 'bench' | 'blade' | 'dust'>(slot: K, id: string): Extract<Item, { slot: K }> {
  const item = itemById(id);
  return (item?.slot === slot ? item : itemById(DEFAULT_IDS[slot])) as Extract<Item, { slot: K }>;
}

/** Resolve equipped item ids to colours. */
export function resolveEquipped(ids: Record<Slot, string>): Equipped {
  return { bench: pick('bench', ids.bench).look, blade: pick('blade', ids.blade).look, dust: pick('dust', ids.dust).look };
}

export const DEFAULT_EQUIPPED: Equipped = resolveEquipped(DEFAULT_IDS);

let cachedIds: Record<Slot, string> | null = null;
let cached = DEFAULT_EQUIPPED;

/** Cheap: recomputed only when the saved `equipped` object changes identity. */
export function equipped(): Equipped {
  const ids = progress.meta.equipped;
  if (ids !== cachedIds) {
    cachedIds = ids;
    cached = resolveEquipped(ids);
  }
  return cached;
}

/** Texture override for a plank material given the equipped wood species (never for logs). */
export function textureFor(material: Material, woodId: string): TextureKey {
  const item = itemById(woodId);
  return material !== 'log' && item?.slot === 'wood' && item.species ? item.species : material;
}

/**
 * Texture key for a level's plank material. A chosen wood species may replace plank woods
 * (never round logs). The cast keeps WoodRenderer compiling until its `woodTexture` parameter
 * is widened from `Material` to `TextureKey` (then drop the cast).
 */
export function textureKeyFor(material: Material): TextureKey {
  return textureFor(material, progress.meta.equipped.wood);
}
