/**
 * Cosmetic sawdust that gathers along the bottom edge of the board, one small mound per cut.
 * One Graphics, redrawn only when a cut adds to it (never per frame); capped. It is not in the
 * input path: the sweep that clears it only runs after the level is solved.
 */
import { Container, Graphics } from 'pixi.js';
import { BOARD } from '../levels/levelTypes';

const MAX_MOUNDS = 22;
const MAX_H = 0.8;
const BASE = BOARD.height - 0.12;
const SWEEP_SECONDS = 0.5;
const FADE_SECONDS = 0.3;
const SEGS = 8;

interface Mound {
  x: number;
  w: number;
  h: number;
  color: number;
}

export class SawdustPile {
  readonly layer = new Container();
  private g = new Graphics();
  private mounds: Mound[] = [];
  private t = 0;
  private reduced = false;

  constructor() {
    this.layer.addChild(this.g);
    this.layer.eventMode = 'none';
    this.g.eventMode = 'none';
  }

  get size(): number {
    return this.mounds.length;
  }

  get sweeping(): boolean {
    return this.t > 0;
  }

  /** Drop a little sawdust under x (board units); `amount` is the sawn length. */
  add(x: number, amount: number, colors: readonly number[]) {
    if (this.t > 0) return;
    const cx = Math.min(BOARD.width - 0.9, Math.max(0.9, x + (Math.random() - 0.5) * 1.2));
    const w = Math.min(1.3, 0.5 + amount * 0.08);
    const h = w * 0.5;
    let near: Mound | null = null;
    for (const m of this.mounds) if (Math.abs(m.x - cx) < m.w * 0.7 && (!near || Math.abs(m.x - cx) < Math.abs(near.x - cx))) near = m;
    if (!near && this.mounds.length >= MAX_MOUNDS) for (const m of this.mounds) if (!near || Math.abs(m.x - cx) < Math.abs(near.x - cx)) near = m;
    if (near) {
      near.h = Math.min(MAX_H, near.h + h * 0.6);
      near.w = Math.min(1.5, near.w + w * 0.15);
    } else this.mounds.push({ x: cx, w, h, color: colors[this.mounds.length % colors.length] ?? 0xd8b98a });
    this.redraw();
  }

  private redraw() {
    const g = this.g;
    g.clear();
    for (const m of this.mounds) {
      const pts: number[] = [m.x - m.w, BASE];
      // Half-ellipse with a slightly peaked top, like a poured heap.
      for (let i = 1; i < SEGS; i++) {
        const a = Math.PI - (i / SEGS) * Math.PI;
        pts.push(m.x + Math.cos(a) * m.w, BASE - Math.pow(Math.sin(a), 1.25) * m.h);
      }
      pts.push(m.x + m.w, BASE);
      g.poly(pts, true).fill({ color: m.color, alpha: 0.9 });
      g.moveTo(m.x - m.w * 0.5, BASE - m.h * 0.55).lineTo(m.x + m.w * 0.15, BASE - m.h * 0.92).stroke({ width: 0.02, color: 0xffffff, alpha: 0.22, cap: 'round' });
    }
  }

  clear() {
    this.mounds.length = 0;
    this.t = 0;
    this.g.clear();
    this.layer.alpha = 1;
    this.layer.position.x = 0;
  }

  /** Start the sweep-away (a whoosh across the board; a fade under reduced motion). */
  sweep(reducedMotion: boolean) {
    if (this.mounds.length === 0 || this.t > 0) return;
    this.reduced = reducedMotion;
    this.t = 0.0001;
  }

  /** Advance the sweep; true while it needs a frame. */
  update(dt: number): boolean {
    if (this.t <= 0) return false;
    this.t += dt;
    const total = this.reduced ? FADE_SECONDS : SWEEP_SECONDS;
    const k = Math.min(1, this.t / total);
    if (k >= 1) {
      this.clear();
      return true;
    }
    if (this.reduced) this.layer.alpha = 1 - k;
    else {
      this.layer.position.x = k * k * (BOARD.width + 2);
      this.layer.alpha = 1 - k * k * k;
    }
    return true;
  }
}
