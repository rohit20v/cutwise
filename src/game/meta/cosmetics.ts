/**
 * Equipped cosmetics, read by the renderer. CONTRACT: the meta agent implements the shop,
 * ownership and persistence behind these functions; defaults equal the original look.
 */
import type { Material } from '../levels/levelTypes';

export interface Equipped {
  /** Workbench surface and grid line colours. */
  bench: { surface: number; grid: number };
  /** Saw blade colours. */
  blade: { body: number; rim: number; hub: number };
  /** Sawdust particle palette. */
  dust: number[];
}

export const DEFAULT_EQUIPPED: Equipped = {
  bench: { surface: 0x2a2b27, grid: 0xf3efe6 },
  blade: { body: 0xc9ccd1, rim: 0xdfe2e6, hub: 0xd98245 },
  dust: [0xe9cf9f, 0xd9b47c, 0xf3e2bf, 0xc89a5f],
};

export function equipped(): Equipped {
  return DEFAULT_EQUIPPED;
}

/**
 * Texture key for a level's plank material. A chosen wood species may replace plank woods
 * (never round logs). Returns the material itself until species exist.
 */
export function textureKeyFor(material: Material): Material {
  return material;
}
