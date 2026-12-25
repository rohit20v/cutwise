/**
 * Procedural wood textures painted on a 2D canvas (no image assets). Deterministic per
 * material. Grain runs along the x axis (the long axis of a plank).
 *
 * Kept independent of PixiJS so the same canvases can be used by the React UI.
 */
import type { Material } from '../levels/levelTypes';

export const TEXTURE_PX_PER_UNIT = 64;
export const TEXTURE_SIZE = 1024; // covers 16 × 16 board units

interface WoodPalette {
  light: [number, number, number];
  dark: [number, number, number];
  ringFreq: number; // rings per unit across the grain
  sharp: number; // latewood band sharpness
  fiber: number; // fine fibre contrast
  knots: number;
}

export const WOOD_PALETTES: Record<Material, WoodPalette> = {
  oak: { light: [206, 168, 118], dark: [146, 104, 62], ringFreq: 1.35, sharp: 3.2, fiber: 0.32, knots: 1 },
  walnut: { light: [128, 86, 56], dark: [66, 40, 25], ringFreq: 1.1, sharp: 2.4, fiber: 0.3, knots: 1 },
  pine: { light: [232, 198, 146], dark: [190, 132, 76], ringFreq: 0.95, sharp: 5, fiber: 0.18, knots: 2 },
};

/** Average edge colour (used for plank thickness/sides). */
export function woodSideColor(m: Material): number {
  const { dark } = WOOD_PALETTES[m];
  const [r, g, b] = dark.map((c) => Math.round(c * 0.62));
  return (r << 16) | (g << 8) | b;
}

export function woodEdgeColor(m: Material): number {
  const { light } = WOOD_PALETTES[m];
  const [r, g, b] = light.map((c) => Math.min(255, Math.round(c * 1.08 + 8)));
  return (r << 16) | (g << 8) | b;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = rand();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const v00 = vals[perm[perm[X] + Y]];
    const v10 = vals[perm[perm[X + 1] + Y]];
    const v01 = vals[perm[perm[X] + Y + 1]];
    const v11 = vals[perm[perm[X + 1] + Y + 1]];
    const u = fade(xf);
    const v = fade(yf);
    return (v00 * (1 - u) + v10 * u) * (1 - v) + (v01 * (1 - u) + v11 * u) * v;
  };
  const fbm = (x: number, y: number, oct = 4) => {
    let s = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      s += amp * noise(x * f, y * f);
      f *= 2.03;
      amp *= 0.5;
    }
    return s;
  };
  return { noise, fbm, rand };
}

const cache = new Map<string, HTMLCanvasElement>();

export function generateWoodCanvas(material: Material, size = TEXTURE_SIZE, pxPerUnit = TEXTURE_PX_PER_UNIT): HTMLCanvasElement {
  const key = `${material}:${size}:${pxPerUnit}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const pal = WOOD_PALETTES[material];
  const seed = material === 'oak' ? 7 : material === 'walnut' ? 21 : 42;
  const { noise, fbm, rand } = makeNoise(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const units = size / pxPerUnit;
  const knots = Array.from({ length: pal.knots }, () => ({
    x: units * (0.2 + rand() * 0.6),
    y: units * (0.15 + rand() * 0.7),
    r: 0.22 + rand() * 0.18,
  }));

  for (let py = 0; py < size; py++) {
    const v = py / pxPerUnit;
    for (let px = 0; px < size; px++) {
      const u = px / pxPerUnit;
      let warp = fbm(u * 0.12, v * 0.45) * 1.8 + fbm(u * 0.6, v * 1.5, 2) * 0.12;
      let knotDark = 0;
      for (const k of knots) {
        const dx = (u - k.x) / (k.r * 3.2);
        const dy = (v - k.y) / k.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < 9) {
          const infl = Math.exp(-d2);
          warp += infl * 0.55 * Math.sign(v - k.y || 1);
          knotDark += Math.exp(-d2 * 3) * 0.9;
        }
      }
      const phase = (v + warp) * pal.ringFreq;
      let ring = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
      ring = Math.pow(ring, pal.sharp);
      const fiber = noise(u * 0.9, v * 22);
      const blot = fbm(u * 0.35, v * 0.35, 3);
      let t = ring * 0.55 + (fiber - 0.5) * pal.fiber + (blot - 0.5) * 0.35 + 0.15 + knotDark;
      t = Math.min(1, Math.max(0, t));
      const i = (py * size + px) * 4;
      data[i] = pal.light[0] + (pal.dark[0] - pal.light[0]) * t;
      data[i + 1] = pal.light[1] + (pal.dark[1] - pal.light[1]) * t;
      data[i + 2] = pal.light[2] + (pal.dark[2] - pal.light[2]) * t;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Gentle varnish sheen.
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, 'rgba(255,240,215,0.06)');
  g.addColorStop(0.5, 'rgba(255,240,215,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.05)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  cache.set(key, canvas);
  return canvas;
}
