/**
 * Visual-only effects: saw guide, saw blade, sawdust particles. Nothing here affects geometry.
 */
import { Container, Graphics } from 'pixi.js';
import type { Point } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { dashed } from './WoodRenderer';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: number;
  rot: number;
  vr: number;
}

const DUST_COLORS = [0xe9cf9f, 0xd9b47c, 0xf3e2bf, 0xc89a5f];
const ACCENT = 0xd98245;

export class Effects {
  readonly layer = new Container();
  private guide = new Graphics();
  private dust = new Graphics();
  private blade = new Container();
  private bladeG = new Graphics();
  private particles: Particle[] = [];
  private bladeSpin = 0;
  private lastCut: { a: Point; b: Point; locked: Point[] } | null = null;
  private lastA: Point | null = null;
  private lastB: Point | null = null;
  private lastLocked: Point[] | null = null;
  private dustDirty = false;
  reducedMotion = false;

  constructor() {
    this.layer.addChild(this.guide, this.dust, this.blade);
    this.blade.addChild(this.bladeG);
    this.drawBlade();
    this.blade.visible = false;
  }

  private drawBlade() {
    const g = this.bladeG;
    const R = 0.42;
    const teeth = 18;
    const pts: number[] = [];
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.55) / teeth) * Math.PI * 2;
      pts.push(Math.cos(a0) * R * 0.86, Math.sin(a0) * R * 0.86, Math.cos(a1) * R, Math.sin(a1) * R);
    }
    g.circle(0.03, 0.05, R).fill({ color: 0x000000, alpha: 0.25 });
    g.poly(pts, true).fill({ color: 0xc9ccd1 }).stroke({ width: 0.02, color: 0x6c7076 });
    g.circle(0, 0, R * 0.72).fill({ color: 0xdfe2e6 });
    g.circle(0, 0, R * 0.72).stroke({ width: 0.015, color: 0x9a9ea4, alpha: 0.8 });
    // Expansion slots.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42).lineTo(Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66);
    }
    g.stroke({ width: 0.025, color: 0x8a8e94 });
    g.circle(0, 0, R * 0.22).fill({ color: ACCENT });
    g.circle(0, 0, R * 0.08).fill({ color: 0x20211f });
  }

  /** Draw the live saw guide. `a`/`b` are the (snapped) stroke ends; `locked` are snap points. */
  setCut(cut: { a: Point; b: Point; locked: Point[] } | null, pointer: Point | null, dt: number) {
    const g = this.guide;
    if (!cut) {
      if (this.lastCut) {
        g.clear();
        this.lastCut = null;
        this.lastA = this.lastB = null;
        this.lastLocked = null;
      }
      this.blade.visible = false;
      return;
    }
    const [a, b] = [cut.a, cut.b];
    // Redraw the guide only when the stroke changed (the controller creates a new object per move).
    if (cut !== this.lastCut || a !== this.lastA || b !== this.lastB || cut.locked !== this.lastLocked) {
      this.lastCut = cut;
      this.lastA = a;
      this.lastB = b;
      this.lastLocked = cut.locked;
      this.drawGuide(g, cut, a, b);
    }
    const at = pointer ?? b;
    this.blade.visible = true;
    this.blade.position.set(at[0], at[1]);
    this.bladeSpin += dt * (this.reducedMotion ? 4 : 18);
    this.blade.rotation = this.bladeSpin;
  }

  /** True while anything here needs a render (particles, live saw). */
  get active(): boolean {
    return this.particles.length > 0 || this.dustDirty || this.blade.visible;
  }

  private drawGuide(g: Graphics, cut: { a: Point; b: Point; locked: Point[] }, a: Point, b: Point) {
    g.clear();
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
      // Glow + main line.
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.2, color: ACCENT, alpha: 0.18, cap: 'round' });
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.05, color: ACCENT, alpha: 1, cap: 'round' });
    }
    g.circle(a[0], a[1], 0.07).fill({ color: ACCENT });
    for (const p of cut.locked) {
      g.circle(p[0], p[1], 0.13).stroke({ width: 0.035, color: 0xf3efe6, alpha: 0.95 });
      g.circle(p[0], p[1], 0.04).fill({ color: 0xf3efe6 });
    }
  }

  emitDust(x: number, y: number, count: number, spread = 1) {
    if (this.reducedMotion) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 2.6) * spread;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 0.6,
        life: 0,
        max: 0.45 + Math.random() * 0.55,
        size: 0.03 + Math.random() * 0.06,
        color: DUST_COLORS[(Math.random() * DUST_COLORS.length) | 0],
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 10,
      });
    }
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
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

  update(dt: number) {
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
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vx *= 1 - 3.2 * dt;
      p.vy = p.vy * (1 - 3.2 * dt) + 3.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const k = 1 - p.life / p.max;
      const s = p.size;
      const c = Math.cos(p.rot) * s;
      const si = Math.sin(p.rot) * s;
      g.poly([p.x - c + si, p.y - si - c, p.x + c + si, p.y + si - c, p.x + c - si, p.y + si + c, p.x - c - si, p.y - si + c]).fill({
        color: p.color,
        alpha: 0.9 * k,
      });
      keep.push(p);
    }
    this.particles = keep;
  }
}
