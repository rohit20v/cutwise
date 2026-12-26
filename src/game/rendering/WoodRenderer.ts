/**
 * Draws wood pieces. Each piece is drawn ONCE in its plank-frame coordinates; moving and
 * rotating only changes the container transform, so the grain travels with the piece.
 */
import { textureKeyFor } from '../meta/cosmetics';
import { Container, Graphics, Matrix, Texture } from 'pixi.js';
import { centroid } from '../geometry/area';
import { linePolygonChords } from '../geometry/intersections';
import type { Point, Polygon } from '../geometry/types';
import type { Piece } from '../engine/rules';
import type { Material } from '../levels/levelTypes';
import { generateWoodCanvas, TEXTURE_PX_PER_UNIT, TEXTURE_SIZE, woodEdgeColor, woodSideColor } from './woodTextures';

const textures = new Map<Material, Texture>();

export function woodTexture(m: Material): Texture {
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
  private shadow = new Graphics();
  private side = new Graphics();
  private readonly piece: Piece;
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
    this.container.addChild(this.body, this.marks, this.overlay);
    this.under.addChild(this.shadow, this.side);
    this.drawBody(textureOrigin);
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

  /** Position/rotate the piece and its under-layer; returns false if nothing changed. */
  setPose(tx: number, ty: number, rot: number, lifted: boolean): boolean {
    if (tx === this.poseTx && ty === this.poseTy && rot === this.poseRot && lifted === this.poseLifted) return false;
    this.poseTx = tx;
    this.poseTy = ty;
    this.poseRot = rot;
    this.poseLifted = lifted;
    this.container.position.set(tx, ty);
    this.container.angle = rot;
    this.under.position.set(tx, ty);
    this.under.angle = rot;
    // Offsets are world-aligned: counter-rotate them into the piece frame.
    const rad = (-rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = lifted ? 0.22 : 0.08;
    const sy = lifted ? 0.38 : 0.14;
    const dx = lifted ? 0.07 : 0.035;
    const dy = lifted ? 0.11 : 0.06;
    this.shadowSprite.position.set(sx * cos - sy * sin, sx * sin + sy * cos);
    this.sideSprite.position.set(dx * cos - dy * sin, dx * sin + dy * cos);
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
        dashed(g, ch.p0, ch.p1, 0.18, 0.12);
      }
    }
    if (vs.hintLines.length) g.stroke({ width: 0.05, color: 0xd98245, alpha: 0.95, cap: 'round' });
    if (vs.solved && vs.fitted) {
      g.poly(pts, true).fill({ color: 0x8fbf7f, alpha: 0.12 });
      g.poly(pts, true).stroke({ width: 0.05, color: 0xb8e0a5, alpha: 0.7, alignment: 1 });
    } else if (vs.fitted) {
      g.poly(pts, true).stroke({ width: 0.05, color: 0xa9d394, alpha: 0.75, alignment: 1 });
    }
    if (vs.selected) {
      g.poly(pts, true).stroke({ width: 0.06, color: 0xf0a46a, alpha: 1, alignment: 0, join: 'round' });
    }
    return true;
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
