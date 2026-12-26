/**
 * Draws wood pieces. Each piece is drawn ONCE in its plank-frame coordinates; moving,
 * rotating and flipping only change the container transform, so the grain travels with the
 * piece (a flipped piece shows its mirrored grain under a back-face tint).
 */
import { SAFE } from '../a11y/colorSafe';
import { textureKeyFor } from '../meta/cosmetics';
import { boardTheme } from '../themes/themes';
import { Container, Graphics, Matrix, Texture } from 'pixi.js';
import { centroid } from '../geometry/area';
import { linePolygonChords } from '../geometry/intersections';
import type { Point, Polygon } from '../geometry/types';
import type { Piece } from '../engine/rules';
import { generateWoodCanvas, TEXTURE_PX_PER_UNIT, TEXTURE_SIZE, woodEdgeColor, woodSideColor, type TextureKey } from './woodTextures';

const textures = new Map<TextureKey, Texture>();

export function woodTexture(m: TextureKey): Texture {
  let t = textures.get(m);
  if (!t) {
    t = Texture.from(generateWoodCanvas(m));
    t.source.style.addressMode = 'repeat';
    t.source.style.scaleMode = 'linear';
    t.source.style.update();
    textures.set(m, t);
  }
  return t;
}

const flat = (poly: Polygon): number[] => poly.flatMap((p) => [p[0], p[1]]);

export interface PieceVisualState {
  selected: boolean;
  fitted: boolean;
  solved: boolean;
  hintLines: [Point, Point][];
}

export class PieceView {
  readonly id: string;
  readonly container = new Container();
  readonly under = new Container();
  private body = new Graphics();
  private marks = new Graphics();
  private overlay = new Graphics();
  /** Back-face tint, shown while the piece is flipped. */
  private back = new Graphics();
  private shadow = new Graphics();
  private side = new Graphics();
  private readonly piece: Piece;
  /** Colour-safe mode: non-hue cues (✓ badge, corner squares, hatching on the back face). */
  private safe = false;
  private badge: Graphics | null = null;
  private backHatch: Graphics | null = null;
  // Cheap change detection (no string keys).
  private hasState = false;
  private lSelected = false;
  private lFitted = false;
  private lSolved = false;
  private lHints: [Point, Point][] | null = null;
  private poseTx = NaN;
  private poseTy = NaN;
  private poseRot = NaN;
  private poseLifted = false;
  private poseFlip = false;
  private readonly shadowSprite: Graphics;
  private readonly sideSprite: Graphics;

  /** `plank` = the level's original plank (plank frame) — used e.g. to find bark edges on logs. */
  readonly plank: Polygon;

  constructor(piece: Piece, textureOrigin: Point, plank: Polygon) {
    this.plank = plank;
    this.id = piece.id;
    this.piece = piece;
    this.shadowSprite = this.shadow;
    this.sideSprite = this.side;
    this.container.addChild(this.body);
    if (piece.knots) this.drawKnots(piece.knots);
    this.container.addChild(this.back, this.marks, this.overlay);
    this.under.addChild(this.shadow, this.side);
    this.drawBody(textureOrigin);
    this.back.poly(flat(piece.shape), true).fill({ color: 0x2a1a0e, alpha: 0.16 });
    this.back.visible = false;
    if (piece.material === 'log') this.drawLogEdges();
    else this.drawMarks();
    this.container.label = piece.id;
  }

  private drawBody(origin: Point) {
    const { shape, material } = this.piece;
    const pts = flat(shape);
    const texMatrix = new Matrix()
      .scale(1 / TEXTURE_PX_PER_UNIT, 1 / TEXTURE_PX_PER_UNIT)
      .translate(origin[0], origin[1]);
    this.body
      .poly(pts, true)
      .fill({ texture: woodTexture(textureKeyFor(material)), matrix: texMatrix, textureSpace: 'global' })
      .poly(pts, true)
      .stroke({ width: 0.07, color: woodEdgeColor(material), alpha: 0.55, alignment: 1, join: 'round' })
      .poly(pts, true)
      .stroke({ width: 0.025, color: 0x1a110a, alpha: 0.75, alignment: 0.5, join: 'round' });

    // Soft drop shadow and plank thickness live in a world-aligned layer below all pieces.
    this.shadow.poly(pts, true).fill({ color: 0x000000, alpha: 0.28 });
    this.shadow.poly(pts, true).stroke({ width: 0.14, color: 0x000000, alpha: 0.1, join: 'round' });
    this.side.poly(pts, true).fill({ color: woodSideColor(material) });
  }

  /** Log pieces: bark band on edges lying on the original rim, fresh-wood stroke on cut faces. */
  private drawLogEdges() {
    const shape = this.piece.shape;
    const plank = this.plank;
    if (plank.length < 3) return;
    const c = centroid(plank);
    const dist = (p: Point) => Math.hypot(p[0] - c[0], p[1] - c[1]);
    const R = plank.reduce((s, p) => s + dist(p), 0) / plank.length;
    const step = 2 * R * Math.sin(Math.PI / plank.length);
    const tol = 1e-3 * R;
    const midMin = R * Math.cos(Math.PI / plank.length) - tol;
    const n = shape.length;
    const bark = new Graphics();
    const cambium = new Graphics();
    const cut = new Graphics();
    const BARK = 0.22;
    const CAMB = 0.035;
    let hasBark = false;
    for (let i = 0; i < n; i++) {
      const a = shape[i];
      const b = shape[(i + 1) % n];
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const rim =
        Math.abs(dist(a) - R) < tol && Math.abs(dist(b) - R) < tol && dist(mid) > midMin && len < step * 1.05;
      if (!rim) {
        cut.moveTo(a[0], a[1]).lineTo(b[0], b[1]);
        continue;
      }
      hasBark = true;
      const md = dist(mid) || 1;
      const nx = (c[0] - mid[0]) / md;
      const ny = (c[1] - mid[1]) / md;
      const q = (d: number): number[] => [a[0] + nx * d, a[1] + ny * d, b[0] + nx * d, b[1] + ny * d];
      const o = q(BARK);
      bark.poly([a[0], a[1], b[0], b[1], o[2], o[3], o[0], o[1]], true);
      const i2 = q(BARK + CAMB);
      cambium.poly([o[0], o[1], o[2], o[3], i2[2], i2[3], i2[0], i2[1]], true);
    }
    cut.stroke({ width: 0.05, color: 0xf3dcae, alpha: 0.8, cap: 'butt' });
    this.marks.addChild(cut);
    if (!hasBark) return;
    bark.fill({ color: 0x4a3a2c });
    cambium.fill({ color: 0xcfae78, alpha: 0.85 });
    // Clip the bark band to the piece so it ends cleanly at cut faces.
    const mask = new Graphics();
    mask.poly(flat(shape), true).fill({ color: 0xffffff });
    this.marks.addChild(bark, cambium, mask);
    bark.mask = mask;
    cambium.mask = mask;
  }

  /** Knots: dark oval with growth rings and a faint swirl, clipped to the piece. */
  private drawKnots(knots: Polygon[]) {
    const g = new Graphics();
    const scaled = (k: Polygon, f: number): number[] => {
      const [cx, cy] = centroid(k);
      return k.flatMap((p) => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f]);
    };
    for (const k of knots) {
      g.poly(scaled(k, 1.6), true).stroke({ width: 0.03, color: 0x4a2c17, alpha: 0.3 });
      g.poly(scaled(k, 1), true).fill({ color: 0x5a361c, alpha: 0.9 });
      g.poly(scaled(k, 0.68), true).stroke({ width: 0.035, color: 0x2a170b, alpha: 0.8 });
      g.poly(scaled(k, 0.38), true).fill({ color: 0x2a170b, alpha: 0.9 });
      g.poly(scaled(k, 1), true).stroke({ width: 0.03, color: 0x2a170b, alpha: 0.7 });
    }
    const mask = new Graphics().poly(flat(this.piece.shape), true).fill({ color: 0xffffff });
    g.mask = mask;
    this.container.addChild(g, mask);
  }

  /** Pencil ruler marks along edges at every whole unit — visual cues for snapping. */
  private drawMarks() {
    const shape = this.piece.shape;
    const c = centroid(shape);
    const n = shape.length;
    for (let i = 0; i < n; i++) {
      const a = shape[i];
      const b = shape[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.6) continue;
      // Inward normal.
      let nx = -dy / len;
      let ny = dx / len;
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      if ((c[0] - mx) * nx + (c[1] - my) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      const axis = Math.abs(dx) > 1e-9 ? 0 : 1;
      const from = Math.min(a[axis], b[axis]);
      const to = Math.max(a[axis], b[axis]);
      for (let k = Math.ceil((from + 1e-6) * 2) / 2; k < to - 1e-6; k += 0.5) {
        const t = (k - a[axis]) / (b[axis] - a[axis]);
        const px = a[0] + dx * t;
        const py = a[1] + dy * t;
        const major = Math.abs(k - Math.round(k)) < 1e-6;
        const l = major ? 0.16 : 0.08;
        this.marks.moveTo(px, py).lineTo(px + nx * l, py + ny * l);
      }
    }
    this.marks.stroke({ width: 0.022, color: 0x2a1a0e, alpha: 0.38 });
  }

  /** Position/rotate/flip the piece and its under-layer; returns false if nothing changed. */
  setPose(tx: number, ty: number, rot: number, lifted: boolean, flip = false): boolean {
    if (
      tx === this.poseTx &&
      ty === this.poseTy &&
      rot === this.poseRot &&
      lifted === this.poseLifted &&
      flip === this.poseFlip
    )
      return false;
    this.poseTx = tx;
    this.poseTy = ty;
    this.poseRot = rot;
    this.poseLifted = lifted;
    this.poseFlip = flip;
    // Pixi applies scale, then rotation, then position: world = R · M · local + t, as in the engine.
    const sxFlip = flip ? -1 : 1;
    this.container.position.set(tx, ty);
    this.container.angle = rot;
    this.container.scale.x = sxFlip;
    this.under.position.set(tx, ty);
    this.under.angle = rot;
    this.under.scale.x = sxFlip;
    this.back.visible = flip;
    this.placeBadge();
    // Offsets are world-aligned: counter-rotate (and un-mirror) them into the piece frame.
    const rad = (-rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = lifted ? 0.22 : 0.08;
    const sy = lifted ? 0.38 : 0.14;
    const dx = lifted ? 0.07 : 0.035;
    const dy = lifted ? 0.11 : 0.06;
    this.shadowSprite.position.set((sx * cos - sy * sin) * sxFlip, sx * sin + sy * cos);
    this.sideSprite.position.set((dx * cos - dy * sin) * sxFlip, dx * sin + dy * cos);
    this.shadowSprite.alpha = lifted ? 0.75 : 1;
    return true;
  }

  /** Returns true if the overlay was redrawn. */
  update(vs: PieceVisualState): boolean {
    if (
      this.hasState &&
      vs.selected === this.lSelected &&
      vs.fitted === this.lFitted &&
      vs.solved === this.lSolved &&
      vs.hintLines === this.lHints
    )
      return false;
    this.hasState = true;
    this.lSelected = vs.selected;
    this.lFitted = vs.fitted;
    this.lSolved = vs.solved;
    this.lHints = vs.hintLines;
    const pts = flat(this.piece.shape);
    const g = this.overlay;
    g.clear();
    for (const [a, b] of vs.hintLines) {
      // Only on pieces the solution stroke fully crosses (i.e. pieces it actually cuts).
      for (const ch of linePolygonChords(this.piece.shape, a, b)) {
        if (ch.t0 < -0.02 || ch.t1 > 1.02) continue;
        dashed(g, ch.p0, ch.p1, this.safe ? 0.28 : 0.18, 0.12);
      }
    }
    const safe = this.safe;
    const accent = safe ? SAFE.accent : boardTheme().accent;
    if (vs.hintLines.length) g.stroke({ width: safe ? 0.075 : 0.05, color: accent, alpha: 0.95, cap: 'round' });
    if (safe) this.drawSafeState(g, pts, vs);
    else {
      if (vs.solved && vs.fitted) {
        g.poly(pts, true).fill({ color: 0x8fbf7f, alpha: 0.12 });
        g.poly(pts, true).stroke({ width: 0.05, color: 0xb8e0a5, alpha: 0.7, alignment: 1 });
      } else if (vs.fitted) {
        g.poly(pts, true).stroke({ width: 0.05, color: 0xa9d394, alpha: 0.75, alignment: 1 });
      }
      if (vs.selected) {
        g.poly(pts, true).stroke({ width: 0.06, color: boardTheme().select, alpha: 1, alignment: 0, join: 'round' });
      }
    }
    if (this.badge) {
      this.badge.visible = safe && vs.fitted;
    }
    return true;
  }

  /** Colour-safe overlay: fitted = thick solid blue edge + ✓ badge; selected = thick yellow edge + corner squares. */
  private drawSafeState(g: Graphics, pts: number[], vs: PieceVisualState) {
    if (vs.fitted) {
      if (vs.solved) g.poly(pts, true).fill({ color: SAFE.fitted, alpha: 0.18 });
      g.poly(pts, true).stroke({ width: 0.1, color: SAFE.ink, alpha: 0.6, alignment: 1, join: 'round' });
      g.poly(pts, true).stroke({ width: 0.075, color: SAFE.fitted, alpha: 1, alignment: 1, join: 'round' });
    }
    if (vs.selected) {
      g.poly(pts, true).stroke({ width: 0.15, color: SAFE.ink, alpha: 0.75, alignment: 0, join: 'round' });
      g.poly(pts, true).stroke({ width: 0.09, color: SAFE.select, alpha: 1, alignment: 0, join: 'round' });
      const r = 0.1;
      for (let i = 0; i < pts.length; i += 2) {
        g.rect(pts[i] - r, pts[i + 1] - r, r * 2, r * 2).fill({ color: SAFE.select }).stroke({ width: 0.03, color: SAFE.ink });
      }
    }
  }

  /** Counter-rotate / un-mirror the ✓ badge so it always reads upright. */
  private placeBadge() {
    const b = this.badge;
    if (!b || Number.isNaN(this.poseRot)) return;
    b.angle = this.poseFlip ? this.poseRot : -this.poseRot;
    b.scale.x = this.poseFlip ? -1 : 1;
  }

  /** Turn the colour-safe cues on/off for this piece (zero cost when off). */
  setColorSafe(on: boolean) {
    if (on === this.safe) return;
    this.safe = on;
    this.hasState = false; // force the overlay to redraw on the next update
    if (on) {
      const c = centroid(this.piece.shape);
      const b = new Graphics();
      const R = 0.27;
      b.circle(0, 0, R).fill({ color: SAFE.ink, alpha: 0.88 }).stroke({ width: 0.04, color: SAFE.paper });
      b.moveTo(-R * 0.45, 0).lineTo(-R * 0.1, R * 0.38).lineTo(R * 0.5, -R * 0.36).stroke({ width: 0.075, color: SAFE.paper, cap: 'round', join: 'round' });
      b.position.set(c[0], c[1]);
      b.visible = false;
      this.badge = b;
      this.container.addChild(b);
      this.placeBadge();
      // Back face (flipped piece): diagonal hatching on top of the tint, so it is not a shade difference alone.
      const h = new Graphics();
      const shape = this.piece.shape;
      let minD = Infinity;
      let maxD = -Infinity;
      for (const [x, y] of shape) {
        minD = Math.min(minD, x - y);
        maxD = Math.max(maxD, x - y);
      }
      for (let d = Math.ceil(minD / 0.3) * 0.3; d < maxD; d += 0.3) {
        for (const ch of linePolygonChords(shape, [d, 0], [d + 1, 1])) h.moveTo(ch.p0[0], ch.p0[1]).lineTo(ch.p1[0], ch.p1[1]);
      }
      h.stroke({ width: 0.035, color: 0x1a110a, alpha: 0.4 });
      this.backHatch = h;
      this.back.addChild(h);
    } else {
      this.badge?.destroy();
      this.badge = null;
      this.backHatch?.destroy();
      this.backHatch = null;
    }
  }

  destroy() {
    this.container.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}

/** Appends a dashed path to g (caller strokes). */
export function dashed(g: Graphics, a: Point, b: Point, dash: number, gap: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return;
  const ux = dx / len;
  const uy = dy / len;
  for (let s = 0; s < len; s += dash + gap) {
    const e = Math.min(len, s + dash);
    g.moveTo(a[0] + ux * s, a[1] + uy * s).lineTo(a[0] + ux * e, a[1] + uy * e);
  }
}

/** Texture origin that centres the 16×16-unit wood tile on a plank (avoids a seam). */
export function textureOriginFor(plank: Polygon): Point {
  const c = centroid(plank);
  const half = TEXTURE_SIZE / TEXTURE_PX_PER_UNIT / 2;
  return [c[0] - half, c[1] - half];
}
