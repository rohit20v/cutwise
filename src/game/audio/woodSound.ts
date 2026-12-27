import type { Material } from '../levels/levelTypes';

/** How a wood species colours the synthesised saw / cut / place sounds. All fields are multipliers except `ping*`. */
export interface WoodSound {
  /** Noise filter centre frequency (brighter > 1, darker < 1). */
  bright: number;
  /** Noise filter resonance (higher = more pitched/"airy" rasp). */
  q: number;
  /** Burst length (shorter = duller). */
  decay: number;
  /** Pitch of the body thump. */
  pitch: number;
  /** Level of the body thump. */
  thud: number;
  /** Resonant "ping" frequency in Hz after a cut/place; 0 = none. */
  pingHz: number;
  pingVol: number;
}

const DEFAULT: WoodSound = { bright: 1, q: 1, decay: 1, pitch: 1, thud: 1, pingHz: 0, pingVol: 0 };

const PROFILES: Record<Material, WoodSound> = {
  oak: { ...DEFAULT, bright: 0.95, pingHz: 1900, pingVol: 0.04 }, // mid, woody, a faint knock
  pine: { bright: 1.2, q: 0.7, decay: 1.15, pitch: 1.15, thud: 0.7, pingHz: 0, pingVol: 0 }, // soft and airy
  walnut: { bright: 0.72, q: 1.1, decay: 1.1, pitch: 0.85, thud: 1.2, pingHz: 0, pingVol: 0 }, // darker
  log: { bright: 0.55, q: 0.8, decay: 0.75, pitch: 0.65, thud: 1.6, pingHz: 0, pingVol: 0 }, // round stock: thuddy
};

/** The profile for a material; anything unknown (or missing) gets the neutral default. */
export function woodSound(material: string | null | undefined): WoodSound {
  return material && Object.prototype.hasOwnProperty.call(PROFILES, material) ? PROFILES[material as Material] : DEFAULT;
}

/** Every material that has a dedicated profile. */
export const WOOD_MATERIALS = Object.keys(PROFILES) as Material[];
