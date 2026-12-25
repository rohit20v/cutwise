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
  // Placeholder: replaced by a dedicated end-grain generator for round logs.
  log: { light: [214, 176, 124], dark: [150, 106, 62], ringFreq: 1.2, sharp: 3, fiber: 0.2, knots: 0 },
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
  return { noise, fbm, rand, vals, perm };
}

const cache = new Map<string, HTMLCanvasElement>();

export function generateWoodCanvas(material: Material, size = TEXTURE_SIZE, pxPerUnit = TEXTURE_PX_PER_UNIT): HTMLCanvasElement {
  const key = `${material}:${size}:${pxPerUnit}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const pal = WOOD_PALETTES[material];
  const seed = material === 'oak' ? 7 : material === 'walnut' ? 21 : 42;
  const { fbm, rand, vals, perm } = makeNoise(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const img = ctx.createImageData(size, size);
  const px32 = new Uint32Array(img.data.buffer);
  // Pack as ABGR on little-endian hosts (every browser we target), RGBA otherwise.
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const pack = (r: number, g: number, b: number) =>
    littleEndian ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;

  const units = size / pxPerUnit;
  const knots = Array.from({ length: pal.knots }, () => ({
    x: units * (0.2 + rand() * 0.6),
    y: units * (0.15 + rand() * 0.7),
    r: 0.22 + rand() * 0.18,
  }));

  // t -> packed colour LUT (replaces three lerps + clamped writes per pixel).
  const LUT_N = 1024;
  const colorLut = new Uint32Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) {
    const t = i / LUT_N;
    colorLut[i] = pack(
      Math.round(pal.light[0] + (pal.dark[0] - pal.light[0]) * t),
      Math.round(pal.light[1] + (pal.dark[1] - pal.light[1]) * t),
      Math.round(pal.light[2] + (pal.dark[2] - pal.light[2]) * t),
    );
  }

  // Ring profile: ring = (0.5 + 0.5 sin(2π f))^sharp is periodic in the phase fraction f.
  const RING_N = 8192;
  const ringLut = new Float32Array(RING_N + 1);
  for (let i = 0; i <= RING_N; i++) ringLut[i] = Math.pow(0.5 + 0.5 * Math.sin((i / RING_N) * Math.PI * 2), pal.sharp);

  // The slow noise fields (warp base, blotches) are smooth at pixel scale: sample them on a
  // coarse grid and bilinearly interpolate instead of evaluating 9 noise octaves per pixel.
  const STEP = 4;
  const G = Math.ceil(size / STEP) + 1;
  const warpGrid = new Float32Array(G * G);
  const blotGrid = new Float32Array(G * G);
  for (let gy = 0; gy < G; gy++) {
    const v = (gy * STEP) / pxPerUnit;
    for (let gx = 0; gx < G; gx++) {
      const u = (gx * STEP) / pxPerUnit;
      warpGrid[gy * G + gx] = fbm(u * 0.12, v * 0.45) * 1.8 + fbm(u * 0.6, v * 1.5, 2) * 0.12;
      blotGrid[gy * G + gx] = fbm(u * 0.35, v * 0.35, 3);
    }
  }
  const rowWarp = new Float32Array(G);
  const rowBlot = new Float32Array(G);

  // Knot influence is local (d2 < 9): precompute each knot's pixel-space bounding box.
  const kb = knots.map((k) => ({
    k,
    x0: Math.max(0, Math.floor((k.x - 3 * k.r * 3.2) * pxPerUnit)),
    x1: Math.min(size - 1, Math.ceil((k.x + 3 * k.r * 3.2) * pxPerUnit)),
    y0: Math.floor((k.y - 3 * k.r) * pxPerUnit),
    y1: Math.ceil((k.y + 3 * k.r) * pxPerUnit),
  }));

  const ringFreq = pal.ringFreq;
  const fiberAmt = pal.fiber;
  const invStep = 1 / STEP;
  const fade = (t: number) => t * t * (3 - 2 * t);

  for (let py = 0; py < size; py++) {
    const v = py / pxPerUnit;
    // Row blend of the coarse grids.
    const gy = Math.floor(py * invStep);
    const fy = py * invStep - gy;
    const o0 = gy * G;
    const o1 = Math.min(gy + 1, G - 1) * G;
    for (let gx = 0; gx < G; gx++) {
      rowWarp[gx] = warpGrid[o0 + gx] * (1 - fy) + warpGrid[o1 + gx] * fy;
      rowBlot[gx] = blotGrid[o0 + gx] * (1 - fy) + blotGrid[o1 + gx] * fy;
    }
    // Knots touching this row.
    let rowKnots: typeof kb | null = null;
    for (const b of kb) if (py >= b.y0 && py <= b.y1) (rowKnots ??= []).push(b);

    // Fibre noise: hoist everything that only depends on the row.
    const fyv = v * 22;
    const fyi = Math.floor(fyv);
    const fvv = fade(fyv - fyi);
    const fY = fyi & 255;
    let cachedXi = NaN;
    let fa = 0;
    let fb = 0;

    const rowBase = py * size;
    for (let px = 0; px < size; px++) {
      const u = px / pxPerUnit;
      const gx = (px * invStep) | 0;
      const fx = px * invStep - gx;
      let warp = rowWarp[gx] * (1 - fx) + rowWarp[gx + 1] * fx;
      const blot = rowBlot[gx] * (1 - fx) + rowBlot[gx + 1] * fx;
      let knotDark = 0;
      if (rowKnots) {
        for (const b of rowKnots) {
          if (px < b.x0 || px > b.x1) continue;
          const k = b.k;
          const dx = (u - k.x) / (k.r * 3.2);
          const dy = (v - k.y) / k.r;
          const d2 = dx * dx + dy * dy;
          if (d2 < 9) {
            warp += Math.exp(-d2) * 0.55 * Math.sign(v - k.y || 1);
            knotDark += Math.exp(-d2 * 3) * 0.9;
          }
        }
      }
      let f = (v + warp) * ringFreq;
      f -= Math.floor(f);
      const ring = ringLut[(f * RING_N + 0.5) | 0];

      // noise(u * 0.9, v * 22) with per-row terms cached.
      const fxv = u * 0.9;
      const fxi = Math.floor(fxv);
      if (fxi !== cachedXi) {
        cachedXi = fxi;
        const X = fxi & 255;
        fa = vals[perm[perm[X] + fY]] * (1 - fvv) + vals[perm[perm[X] + fY + 1]] * fvv;
        fb = vals[perm[perm[X + 1] + fY]] * (1 - fvv) + vals[perm[perm[X + 1] + fY + 1]] * fvv;
      }
      const fiber = fa + (fb - fa) * fade(fxv - fxi);

      let t = ring * 0.55 + (fiber - 0.5) * fiberAmt + (blot - 0.5) * 0.35 + 0.15 + knotDark;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      px32[rowBase + px] = colorLut[(t * LUT_N + 0.5) | 0];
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
