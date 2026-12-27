/**
 * Booster overlays: the Laser Guide cut line and the X-Ray solution outlines.
 * Geometry is drawn once per call; animation is transforms/alpha only. `update` reports whether
 * anything is still moving, so the renderer renders continuously only while an overlay animates.
 */
import { Container, Graphics } from 'pixi.js';
import { SAFE } from '../a11y/colorSafe';
import type { Point, Polygon } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { dashed } from './WoodRenderer';

/** Cool cyan: apart from the warm hint pencil and the cream target line. */
const COOL = 0x6fdcea;
const PAPER = 0xf6fbfb;
const LASER_FADE_IN = 0.18;
/** The laser pulses for 3 cycles in 1.8 s, then holds still (WCAG 2.2.2) and stops forcing a render every frame. */
const PULSE_CYCLES = 3;
const PULSE_SECONDS = 1.8;
const PULSE_RATE = (2 * Math.PI * PULSE_CYCLES) / PULSE_SECONDS;
const PULSE_END = 2 * Math.PI * PULSE_CYCLES;
const SCAN_SECONDS = 0.5;
const XRAY_FADE_OUT = 0.25;

export class BoosterOverlays {
  readonly layer = new Container();
  private laser = new Container();
  private halo = new Graphics();
  private core = new Graphics();
  private capA = new Graphics();
  private capB = new Graphics();
  private xray = new Container();
  private xrayG = new Graphics();
  private scanMask = new Graphics();
  private scanLine = new Graphics();
  private safe = false;
  private laserSeg: readonly [Point, Point] | null = null;
  private xrayPolys: readonly Polygon[] | null = null;
  private pulse = 0;
  private laserIn = 0;
  /** 0 = no scan, else seconds into the reveal. */
  private scan = 0;
  private fadeOut = 0;

  constructor() {
    this.laser.addChild(this.halo, this.core, this.capA, this.capB);
    this.laser.visible = false;
    this.scanMask.rect(0, 0, BOARD.width, BOARD.height).fill({ color: 0xffffff });
    this.scanLine.rect(-0.02, 0, 0.04, BOARD.height).fill({ color: PAPER });
    this.scanLine.visible = false;
    this.xray.addChild(this.xrayG, this.scanLine);
    this.xray.visible = false;
    this.layer.addChild(this.xray, this.laser);
  }

  setColorSafe(on: boolean) {
    this.safe = on;
    if (this.laserSeg) this.drawLaser(this.laserSeg);
    if (this.xrayPolys) this.drawXray(this.xrayPolys);
  }

  showLaser(seg: readonly [Point, Point] | null) {
    this.laserSeg = seg;
    this.laser.visible = !!seg;
    if (!seg) return;
    this.drawLaser(seg);
    this.pulse = 0;
    this.laserIn = 0;
    this.laser.alpha = 0;
  }

  showXray(polys: readonly Polygon[] | null, reducedMotion: boolean) {
    if (!polys) {
      if (this.xrayPolys && this.xray.visible && !reducedMotion) this.fadeOut = XRAY_FADE_OUT;
      else this.xray.visible = false;
      this.xrayPolys = null;
      this.endScan();
      return;
    }
    this.xrayPolys = polys;
    this.fadeOut = 0;
    this.drawXray(polys);
    this.xray.visible = true;
    this.xray.alpha = 1;
    this.scan = reducedMotion ? 0 : 0.0001;
    // The mask is in the tree only while it masks (a mask object drawn on its own is a white rect).
    this.endScan();
    if (this.scan) {
      this.xray.addChild(this.scanMask);
      this.xrayG.mask = this.scanMask;
    }
    this.scanMask.scale.x = this.scan ? 0 : 1;
    this.scanLine.visible = !!this.scan;
  }

  private endScan() {
    this.scan = 0;
    this.xrayG.mask = null;
    this.scanMask.parent?.removeChild(this.scanMask);
    this.scanLine.visible = false;
  }

  private drawLaser(seg: readonly [Point, Point]) {
    const [a, b] = seg;
    const s = this.safe;
    this.halo.clear();
    this.halo.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: s ? 0.3 : 0.24, color: s ? SAFE.fitted : COOL, alpha: 0.28, cap: 'round' });
    const g = this.core;
    g.clear();
    if (s) {
      // Colour-safe: thicker dashes instead of a solid line, square end caps.
      dashed(g, a, b, 0.3, 0.14);
      g.stroke({ width: 0.1, color: PAPER, cap: 'butt' });
    } else {
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.06, color: PAPER, cap: 'round' });
    }
    for (const [cap, p] of [[this.capA, a], [this.capB, b]] as const) {
      cap.clear();
      cap.position.set(p[0], p[1]);
      if (s) {
        cap.rect(-0.17, -0.17, 0.34, 0.34).stroke({ width: 0.06, color: PAPER });
        cap.rect(-0.07, -0.07, 0.14, 0.14).fill({ color: SAFE.fitted });
      } else {
        cap.circle(0, 0, 0.17).stroke({ width: 0.045, color: PAPER });
        cap.circle(0, 0, 0.06).fill({ color: COOL });
      }
    }
  }

  private drawXray(polys: readonly Polygon[]) {
    const s = this.safe;
    const g = this.xrayG;
    g.clear();
    for (const poly of polys) {
      if (poly.length < 3) continue;
      g.poly(poly.flat(), true).fill({ color: s ? SAFE.fitted : COOL, alpha: s ? 0.16 : 0.1 });
    }
    for (const poly of polys) {
      if (poly.length < 3) continue;
      if (s) {
        // Colour-safe: dashed, thicker outline.
        for (let i = 0; i < poly.length; i++) dashed(g, poly[i], poly[(i + 1) % poly.length], 0.24, 0.14);
        g.stroke({ width: 0.07, color: PAPER });
      } else g.poly(poly.flat(), true).stroke({ width: 0.04, color: COOL, alpha: 0.95, join: 'round' });
    }
  }

  /** Advance animations; true while a render is needed every frame. */
  update(dt: number, reducedMotion: boolean): boolean {
    let active = false;
    if (this.laser.visible) {
      if (reducedMotion) this.laser.alpha = 1;
      else {
        this.laserIn = Math.min(LASER_FADE_IN, this.laserIn + dt);
        this.laser.alpha = this.laserIn / LASER_FADE_IN;
        const pulsing = this.pulse < PULSE_END;
        this.pulse = Math.min(PULSE_END, this.pulse + dt * PULSE_RATE);
        const w = Math.sin(this.pulse); // ends at 0: the resting state
        this.halo.alpha = 0.7 + 0.3 * w;
        const k = 1 + 0.12 * w;
        this.capA.scale.set(k);
        this.capB.scale.set(k);
        // Still fading in or pulsing: keep rendering; once both are done the frame is static.
        active = pulsing || this.laserIn < LASER_FADE_IN;
      }
    }
    if (this.scan > 0) {
      this.scan += dt;
      const k = Math.min(1, this.scan / SCAN_SECONDS);
      const e = 1 - (1 - k) * (1 - k);
      this.scanMask.scale.x = e;
      this.scanLine.position.x = e * BOARD.width;
      this.scanLine.alpha = 1 - k;
      if (k >= 1) {
        this.endScan();
      }
      active = true;
    }
    if (this.fadeOut > 0) {
      this.fadeOut -= dt;
      this.xray.alpha = Math.max(0, this.fadeOut / XRAY_FADE_OUT);
      if (this.fadeOut <= 0) this.xray.visible = false;
      active = true;
    }
    return active;
  }
}
