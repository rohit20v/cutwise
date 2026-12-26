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
  seed: number;
  light: [number, number, number];
  dark: [number, number, number];
  ringFreq: number; // rings per unit across the grain
  sharp: number; // latewood band sharpness
  fiber: number; // fine fibre contrast
  knots: number;
}

export const WOOD_PALETTES: Record<Material, WoodPalette> = {
  oak: { seed: 7, light: [206, 168, 118], dark: [146, 104, 62], ringFreq: 1.35, sharp: 3.2, fiber: 0.32, knots: 1 },
  walnut: { seed: 21, light: [128, 86, 56], dark: [66, 40, 25], ringFreq: 1.1, sharp: 2.4, fiber: 0.3, knots: 1 },
  pine: { seed: 42, light: [232, 198, 146], dark: [190, 132, 76], ringFreq: 0.95, sharp: 5, fiber: 0.18, knots: 2 },
  // Round logs use the dedicated end-grain generator (generateLogCanvas); palette = end-grain colours.
  log: { seed: 99, light: [228, 198, 150], dark: [146, 108, 66], ringFreq: 1.2, sharp: 3, fiber: 0.2, knots: 0 },
};

/** Shop wood species: plank textures a player can equip over the level's own wood. */
export type WoodSpecies = 'cherry' | 'maple' | 'ash' | 'padauk' | 'zebrawood' | 'ebony';
export type TextureKey = Material | WoodSpecies;

const SPECIES_PALETTES: Record<WoodSpecies, WoodPalette> = {
  cherry: { seed: 11, light: [196, 122, 84], dark: [130, 66, 42], ringFreq: 1.25, sharp: 2.6, fiber: 0.22, knots: 0 },
  maple: { seed: 13, light: [238, 218, 178], dark: [208, 176, 128], ringFreq: 1.6, sharp: 2, fiber: 0.12, knots: 0 },
  ash: { seed: 17, light: [222, 200, 154], dark: [168, 134, 88], ringFreq: 0.85, sharp: 4.2, fiber: 0.34, knots: 1 },
  padauk: { seed: 19, light: [206, 86, 46], dark: [122, 38, 24], ringFreq: 1, sharp: 2.2, fiber: 0.2, knots: 0 },
  zebrawood: { seed: 23, light: [216, 178, 122], dark: [52, 34, 24], ringFreq: 2.6, sharp: 6, fiber: 0.16, knots: 0 },
  ebony: { seed: 29, light: [94, 72, 60], dark: [38, 28, 24], ringFreq: 1.1, sharp: 2, fiber: 0.18, knots: 0 },
};

const paletteFor = (k: TextureKey): WoodPalette => (k in SPECIES_PALETTES ? SPECIES_PALETTES[k as WoodSpecies] : WOOD_PALETTES[k as Material]);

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

export function generateWoodCanvas(material: TextureKey, size = TEXTURE_SIZE, pxPerUnit = TEXTURE_PX_PER_UNIT): HTMLCanvasElement {
  const key = `${material}:${size}:${pxPerUnit}`;
  const hit = cache.get(key);
  if (hit) return hit;

  if (material === 'log') {
    const c = generateLogCanvas(size, pxPerUnit);
    cache.set(key, c);
    return c;
  }
  const pal = paletteFor(material);
  const { fbm, rand, vals, perm } = makeNoise(pal.seed);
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


/** Fast atan2 returning a fraction of a turn in [0,1). */
function atanTurn(y: number, x: number): number {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  const mx = ax > ay ? ax : ay;
  if (mx === 0) return 0;
  const a = (ax < ay ? ax : ay) / mx;
  const s = a * a;
  let r = (((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a);
  if (ay > ax) r = 1.5707963 - r;
  if (x < 0) r = 3.1415927 - r;
  if (y < 0) r = -r;
  const t = r * 0.15915494;
  return t < 0 ? t + 1 : t;
}

/**
 * End-grain of a log cross-section: concentric, slightly irregular growth rings around the
 * texture centre, dark heartwood fading to pale sapwood, medullary rays, drying checks and
 * saw marks. Same speed tricks as the plank generator (coarse noise grid + LUTs + Uint32 writes).
 */
function generateLogCanvas(size: number, pxPerUnit: number): HTMLCanvasElement {
  const { fbm, rand } = makeNoise(WOOD_PALETTES.log.seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const img = ctx.createImageData(size, size);
  const px32 = new Uint32Array(img.data.buffer);
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const pack = (r: number, g: number, b: number) =>
    littleEndian ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;

  const pal = WOOD_PALETTES.log;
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

  // Ring profile: slow rise through earlywood, sharp latewood edge.
  const RING_N = 4096;
  const ringLut = new Float32Array(RING_N + 1);
  for (let i = 0; i <= RING_N; i++) {
    const f = i / RING_N;
    ringLut[i] = f < 0.7 ? 0.12 + 0.2 * (f / 0.7) : 0.32 + 0.68 * Math.pow(Math.sin(((f - 0.7) / 0.3) * Math.PI * 0.5), 1.2) * (f > 0.97 ? (1 - f) / 0.03 : 1);
  }

  // Medullary rays: peaky random pattern over the angle.
  const ANG_N = 2048;
  const base = Array.from({ length: 256 }, () => rand());
  const rayLut = new Float32Array(ANG_N);
  for (let i = 0; i < ANG_N; i++) {
    const x = (i / ANG_N) * 256;
    const i0 = Math.floor(x) & 255;
    const fr = x - Math.floor(x);
    const v = base[i0] * (1 - fr) + base[(i0 + 1) & 255] * fr;
    rayLut[i] = Math.pow(v, 5);
  }
  // Saw marks: 1D jittered line strengths.
  const SAW_N = 4096;
  const sawLut = new Float32Array(SAW_N);
  for (let i = 0; i < SAW_N; i++) sawLut[i] = rand() - 0.5;

  const cx = size / 2;
  const STEP = 4;
  const G = Math.ceil(size / STEP) + 1;
  const warpGrid = new Float32Array(G * G);
  const blotGrid = new Float32Array(G * G);
  for (let gy = 0; gy < G; gy++) {
    const v = (gy * STEP) / pxPerUnit;
    for (let gx = 0; gx < G; gx++) {
      const u = (gx * STEP) / pxPerUnit;
      // Low-frequency radial displacement (rings aren't perfect circles) + finer ring wobble.
      warpGrid[gy * G + gx] = (fbm(u * 0.22, v * 0.22, 3) - 0.5) * 0.9 + (fbm(u * 1.3 + 40, v * 1.3, 2) - 0.5) * 0.22;
      blotGrid[gy * G + gx] = fbm(u * 0.5 + 9, v * 0.5, 3);
    }
  }
  const rowWarp = new Float32Array(G);
  const rowBlot = new Float32Array(G);

  // Drying checks: radial cracks from the pith.
  const cracks = [
    { a: rand(), len: 1.7 + rand() * 0.6, w: 0.014 },
    { a: rand(), len: 1.1 + rand() * 0.5, w: 0.011 },
  ];
  const invStep = 1 / STEP;
  const sawC = 0.96;
  const sawS = 0.28;

  for (let py = 0; py < size; py++) {
    const gy = Math.floor(py * invStep);
    const fy = py * invStep - gy;
    const o0 = gy * G;
    const o1 = Math.min(gy + 1, G - 1) * G;
    for (let gx = 0; gx < G; gx++) {
      rowWarp[gx] = warpGrid[o0 + gx] * (1 - fy) + warpGrid[o1 + gx] * fy;
      rowBlot[gx] = blotGrid[o0 + gx] * (1 - fy) + blotGrid[o1 + gx] * fy;
    }
    const dy = (py - cx) / pxPerUnit;
    const rowBase = py * size;
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / pxPerUnit;
      const gx = (px * invStep) | 0;
      const fx = px * invStep - gx;
      const warp = rowWarp[gx] * (1 - fx) + rowWarp[gx + 1] * fx;
      const blot = rowBlot[gx] * (1 - fx) + rowBlot[gx + 1] * fx;
      const r = Math.sqrt(dx * dx + dy * dy);
      const turn = atanTurn(dy, dx);
      // Warp grows with radius so the pith stays round; ring spacing tightens outward.
      const rr = r + warp * Math.min(1, r * 0.6);
      let ph = 1.9 * rr + 0.32 * rr * rr;
      ph -= Math.floor(ph);
      const ring = ringLut[(ph * RING_N + 0.5) | 0];

      // Heartwood (dark core) -> sapwood (pale) towards the rim.
      let sap = (rr - 1.4) / 1.6;
      sap = sap < 0 ? 0 : sap > 1 ? 1 : sap;
      sap = sap * sap * (3 - 2 * sap);
      const rayAmt = r > 0.25 ? rayLut[(turn * ANG_N) | 0] * Math.min(1, (r - 0.25) * 2) : 0;

      let t = ring * 0.5 * (1 - 0.35 * sap) + 0.3 * (1 - sap) + 0.02 + (blot - 0.5) * 0.22 - rayAmt * 0.1;
      // Pith.
      if (r < 0.14) t += (1 - r / 0.14) * 0.3;
      // Drying checks.
      for (let k = 0; k < 2; k++) {
        const c = cracks[k];
        if (r > 0.08 && r < c.len) {
          let da = turn - c.a + warp * 0.02;
          da -= Math.round(da);
          const d = Math.abs(da) * 6.2832 * r;
          const w = c.w * (1.2 - r / c.len * 0.6);
          if (d < w * 2) t += (1 - d / (w * 2)) * 0.7;
        }
      }
      // Saw marks.
      t += sawLut[((px * sawC + py * sawS) * 0.5 + 8192) & (SAW_N - 1)] * 0.05;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      px32[rowBase + px] = colorLut[(t * LUT_N + 0.5) | 0];
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
