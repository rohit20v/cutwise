/**
 * Visual-only effects: saw guide, saw blade, sawdust particles. Nothing here affects geometry.
 */
import { Container, Graphics } from 'pixi.js';
import type { Point } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { DEFAULT_EQUIPPED, type Equipped } from '../meta/cosmetics';
import { SAFE } from '../a11y/colorSafe';
import { boardTheme } from '../themes/themes';
import { lowPower } from '../platform/power';
import { dashed } from './WoodRenderer';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  /** Half-extents of the (rotating) rectangle. */
  size: number;
  thin: number;
  color: number;
  rot: number;
  vr: number;
}

/** A brightening stroke running along a perfect cut's kerf. */
interface Sweep {
  a: Point;
  b: Point;
  t: number;
}

const MAX_PARTICLES = 600;
const MAX_SWEEPS = 4;
const SWEEP_TIME = 0.32;
const BRASS = [0xc9a24a, 0xdcbb68, 0xb08a38];
const BRASS_SWEEP = 0xe8cf86;
/** Combo heat: the guide warms from the theme accent toward this at combos 2-4 and turns bright at 5+. */
const HEAT_WARM = 0xffc247;
const HEAT_EDGE = 0xfff0c8;
const HEAT_COMBO_MAX = 5;
const SPARK_EVERY = 0.07;
const mix = (a: number, b: number, k: number): number => {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k;
  return ((r | 0) << 16) | ((g | 0) << 8) | (bl | 0);
};
/** Live saw/jigsaw stroke (engine.cutPreview). `path` = freehand jigsaw line, world coords. */
interface CutGuide {
  a: Point;
  b: Point;
  locked: Point[];
  path?: Point[];
}


export class Effects {
  readonly layer = new Container();
  private guide = new Graphics();
  private dust = new Graphics();
  private sweeps = new Graphics();
  private blade = new Container();
  private bladeG = new Graphics();
  private particles: Particle[] = [];
  private sweepList: Sweep[] = [];
  private palette: Equipped = DEFAULT_EQUIPPED;
  private accent = boardTheme().accent;
  private safe = false;
  private bladeSpin = 0;
  /** Consecutive perfect cuts shown on the guide (0 = cold). */
  private heat = 0;
  private pips = new Graphics();
  private pipsKey = -1;
  private sparkT = 0;
  private lastCut: { a: Point; b: Point; locked: Point[] } | null = null;
  private dustDirty = false;
  reducedMotion = false;

  constructor() {
    this.layer.addChild(this.guide, this.sweeps, this.dust, this.pips, this.blade);
    this.pips.visible = false;
    this.blade.addChild(this.bladeG);
    this.drawBlade();
    this.blade.visible = false;
  }

  /** Apply equipped cosmetics (blade colours, dust palette). */
  applyCosmetics(eq: Equipped) {
    this.palette = eq;
    this.accent = this.safe ? SAFE.accent : boardTheme().accent;
    this.bladeG.clear();
    this.drawBlade();
  }

  /** Combo heat of the saw guide (consecutive perfect cuts); 0 cools it. Redraws the live guide once on change. */
  setHeat(combo: number) {
    const h = combo >= 2 ? combo : 0;
    if (h === this.heat) return;
    this.heat = h;
    this.lastCut = null;
  }

  get dustColors(): readonly number[] {
    return this.palette.dust;
  }

  get heated(): boolean {
    return this.heat > 0;
  }

  /** Colour-safe: orange (Okabe-Ito) guide; the live guide is redrawn on its next change. */
  setColorSafe(on: boolean) {
    this.safe = on;
    this.accent = on ? SAFE.accent : boardTheme().accent;
    this.lastCut = null; // force the guide to redraw with the new colour
  }

  private drawBlade() {
    const g = this.bladeG;
    const { body, rim, hub } = this.palette.blade;
    const R = 0.42;
    const teeth = 18;
    const pts: number[] = [];
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.55) / teeth) * Math.PI * 2;
      pts.push(Math.cos(a0) * R * 0.86, Math.sin(a0) * R * 0.86, Math.cos(a1) * R, Math.sin(a1) * R);
    }
    g.circle(0.03, 0.05, R).fill({ color: 0x000000, alpha: 0.25 });
    g.poly(pts, true).fill({ color: body }).stroke({ width: 0.02, color: 0x6c7076 });
    g.circle(0, 0, R * 0.72).fill({ color: rim });
    g.circle(0, 0, R * 0.72).stroke({ width: 0.015, color: 0x9a9ea4, alpha: 0.8 });
    // Expansion slots.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42).lineTo(Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66);
    }
    g.stroke({ width: 0.025, color: 0x8a8e94 });
    g.circle(0, 0, R * 0.22).fill({ color: hub });
    g.circle(0, 0, R * 0.08).fill({ color: 0x20211f });
  }

  /** Draw the live saw guide. `a`/`b` are the (snapped) stroke ends; `locked` are snap points. */
  setCut(cut: CutGuide | null, pointer: Point | null, dt: number) {
    const g = this.guide;
    if (!cut) {
      if (this.lastCut) {
        g.clear();
        this.lastCut = null;
      }
      this.blade.visible = false;
      this.pips.visible = false;
      return;
    }
    const [a, b] = [cut.a, cut.b];
    // Redraw only when the guide object changed: PointerController builds a fresh one on every move
    // (jigsaw included, even though its `path` array grows in place), so identity covers a/b/locked/path.
    if (cut !== this.lastCut) {
      this.lastCut = cut;
      this.drawGuide(g, cut, a, b);
    }
    const at = pointer ?? b;
    this.blade.visible = true;
    this.blade.position.set(at[0], at[1]);
    this.bladeSpin += dt * (this.reducedMotion ? 4 : 18);
    this.blade.rotation = this.bladeSpin;
    this.updateHeat(a, b, at, dt, cut.path === undefined);
  }

  /** Heat pips (colour-safe: a count, not a hue) and kerf sparks while the guide is live. */
  private updateHeat(a: Point, b: Point, at: Point, dt: number, straight: boolean) {
    const pips = this.pips;
    const show = this.safe && this.heat >= 2;
    pips.visible = show;
    if (show) {
      const n = Math.min(HEAT_COMBO_MAX, this.heat);
      if (this.pipsKey !== n) {
        this.pipsKey = n;
        pips.clear();
        for (let i = 0; i < HEAT_COMBO_MAX; i++) {
          const x = (i - (HEAT_COMBO_MAX - 1) / 2) * 0.2;
          if (i < n) pips.rect(x - 0.07, -0.07, 0.14, 0.14).fill({ color: 0xffffff }).stroke({ width: 0.025, color: 0x101010 });
          else pips.rect(x - 0.07, -0.07, 0.14, 0.14).stroke({ width: 0.025, color: 0xffffff, alpha: 0.8 });
        }
      }
      pips.position.set(at[0], at[1] - 0.8);
    } else this.pipsKey = -1;
    if (this.heat < HEAT_COMBO_MAX || !straight || this.reducedMotion || lowPower()) return;
    this.sparkT += dt;
    if (this.sparkT < SPARK_EVERY) return;
    this.sparkT = 0;
    const t = Math.random();
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const side = Math.random() < 0.5 ? -1 : 1;
    const sp = 0.6 + Math.random() * 1.2;
    const size = 0.022 + Math.random() * 0.025;
    this.spawn(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx * side * sp, ny * side * sp - 0.5, 0.25 + Math.random() * 0.25, size, size * 0.5, BRASS[(Math.random() * 3) | 0]);
  }

  /** True while anything here needs a render (particles, live saw). */
  get active(): boolean {
    return this.particles.length > 0 || this.sweepList.length > 0 || this.dustDirty || this.blade.visible;
  }

  private drawGuide(g: Graphics, cut: CutGuide, a: Point, b: Point) {
    g.clear();
    if (cut.path && cut.path.length > 1) {
      // Jigsaw: the freehand line itself (it extends straight past its ends when applied).
      const [p0, ...rest] = cut.path;
      g.moveTo(p0[0], p0[1]);
      for (const p of rest) g.lineTo(p[0], p[1]);
      g.stroke({ width: 0.2, color: this.accent, alpha: 0.18, cap: 'round', join: 'round' });
      g.moveTo(p0[0], p0[1]);
      for (const p of rest) g.lineTo(p[0], p[1]);
      g.stroke({ width: 0.05, color: this.accent, alpha: 1, cap: 'round', join: 'round' });
      g.circle(p0[0], p0[1], 0.07).fill({ color: this.accent });
      return;
    }
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      const ux = dx / len;
      const uy = dy / len;
      const far = BOARD.width + BOARD.height;
      // Faint full-length guide.
      dashed(g, [a[0] - ux * far, a[1] - uy * far], [b[0] + ux * far, b[1] + uy * far], 0.2, 0.16);
      g.stroke({ width: 0.025, color: 0xf3efe6, alpha: 0.22 });
      // Glow + main line; combo heat warms the colour (2-4), then adds a bright core edge (5+).
      const k = this.heat >= 2 ? Math.min(1, (this.heat - 1) / (HEAT_COMBO_MAX - 1)) : 0;
      const col = mix(this.accent, HEAT_WARM, k * 0.85);
      // Colour-safe: heat is also thicker, so it never depends on hue alone.
      const w = 0.05 + (this.safe ? 0.04 : 0.02) * k;
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.2 + 0.05 * k, color: col, alpha: 0.18 + 0.08 * k, cap: 'round' });
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: w, color: col, alpha: 1, cap: 'round' });
      if (this.heat >= HEAT_COMBO_MAX) g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.02, color: HEAT_EDGE, alpha: 0.95, cap: 'round' });
    }
    g.circle(a[0], a[1], 0.07).fill({ color: this.accent });
    for (const p of cut.locked) {
      g.circle(p[0], p[1], 0.13).stroke({ width: 0.035, color: 0xf3efe6, alpha: 0.95 });
      g.circle(p[0], p[1], 0.04).fill({ color: 0xf3efe6 });
    }
  }

  private spawn(x: number, y: number, vx: number, vy: number, max: number, size: number, thin: number, color: number) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({ x, y, vx, vy, life: 0, max, size, thin, color, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 10 });
  }

  emitDust(x: number, y: number, count: number, spread = 1) {
    if (this.reducedMotion) count = Math.ceil(count / 3);
    const colors = this.palette.dust;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 2.6) * spread;
      const size = 0.03 + Math.random() * 0.06;
      this.spawn(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp - 0.6, 0.45 + Math.random() * 0.55, size, size, colors[(Math.random() * colors.length) | 0]);
    }
  }

  /** Sawdust along a finished cut. */
  burstAlong(a: Point, b: Point) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(6, Math.round(len * 10));
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      this.emitDust(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 2, 0.9);
    }
  }

  /** Crisp brass flecks along a perfect cut, plus a bright sweep down the kerf. */
  perfectAlong(a: Point, b: Point) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(Math.min(26, 6 + len * 3) / (this.reducedMotion ? 3 : 1));
    const nx = -(b[1] - a[1]) / (len || 1);
    const ny = (b[0] - a[0]) / (len || 1);
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const side = Math.random() < 0.5 ? -1 : 1;
      const sp = 0.8 + Math.random() * 1.8;
      const size = 0.025 + Math.random() * 0.035;
      this.spawn(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx * side * sp, ny * side * sp - 0.4, 0.4 + Math.random() * 0.4, size, size * 0.6, BRASS[i % BRASS.length]);
    }
    if (this.sweepList.length >= MAX_SWEEPS) this.sweepList.shift();
    this.sweepList.push({ a, b, t: 0 });
  }

  /** Wood shavings spilling over the solved outline. */
  shavings(cx: number, cy: number, spread: number) {
    const n = this.reducedMotion ? 10 : 34;
    const colors = this.palette.dust;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const sp = 0.8 + Math.random() * 1.6;
      this.spawn(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.6, Math.cos(ang) * sp, Math.sin(ang) * sp - 1.4, 0.8 + Math.random() * 0.6, 0.1 + Math.random() * 0.1, 0.022, colors[(Math.random() * colors.length) | 0]);
    }
  }

  /** Perfect-solve burst: slow brass flecks and shavings radiating from a target piece. */
  flourishBurst(cx: number, cy: number, spread: number) {
    const colors = this.palette.dust;
    for (let i = 0; i < 44; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread * 0.8;
      const sp = 0.9 + Math.random() * 2;
      const size = 0.03 + Math.random() * 0.045;
      const brass = i % 3 !== 0;
      this.spawn(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, Math.cos(ang) * sp, Math.sin(ang) * sp - 0.8, 0.7 + Math.random() * 0.5, size, brass ? size * 0.6 : 0.022, brass ? BRASS[i % BRASS.length] : colors[(Math.random() * colors.length) | 0]);
    }
  }

  private updateSweeps(dt: number) {
    const g = this.sweeps;
    const list = this.sweepList;
    if (list.length === 0) return;
    g.clear();
    let n = 0;
    for (const s of list) {
      s.t += dt;
      const k = s.t / SWEEP_TIME;
      if (k >= 1) continue;
      list[n++] = s;
      // A bright segment runs a→b; under reduced motion the whole kerf just fades.
      const head = this.reducedMotion ? 1 : k;
      const tail = this.reducedMotion ? 0 : Math.max(0, k - 0.45);
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      g.moveTo(s.a[0] + dx * tail, s.a[1] + dy * tail)
        .lineTo(s.a[0] + dx * head, s.a[1] + dy * head)
        .stroke({ width: 0.06, color: BRASS_SWEEP, alpha: 0.9 * (1 - k), cap: 'round' });
    }
    list.length = n;
    if (n === 0) g.clear();
  }

  update(dt: number) {
    this.updateSweeps(dt);
    if (this.particles.length === 0) {
      if (this.dustDirty) {
        this.dust.clear();
        this.dustDirty = false;
      }
      return;
    }
    this.dustDirty = true;
    const g = this.dust;
    g.clear();
    const list = this.particles;
    let n = 0;
    for (const p of list) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vx *= 1 - 3.2 * dt;
      p.vy = p.vy * (1 - 3.2 * dt) + 3.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const k = 1 - p.life / p.max;
      const cr = Math.cos(p.rot);
      const sr = Math.sin(p.rot);
      const ax = cr * p.size;
      const ay = sr * p.size;
      const bx = -sr * p.thin;
      const by = cr * p.thin;
      g.moveTo(p.x - ax - bx, p.y - ay - by)
        .lineTo(p.x + ax - bx, p.y + ay - by)
        .lineTo(p.x + ax + bx, p.y + ay + by)
        .lineTo(p.x - ax + bx, p.y - ay + by)
        .closePath()
        .fill({ color: p.color, alpha: 0.9 * k });
      list[n++] = p;
    }
    list.length = n;
  }
}
