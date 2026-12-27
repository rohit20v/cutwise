/**
 * Visuals for the chapter 8–13 mechanics: lathe spindle and fixed saw lines, the mirror line and its
 * reflected stroke preview, conveyor lanes, the night lamp, and the turn / spring animations. Draws
 * once per change and only moves display objects per frame (no per-frame allocation).
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { centroid } from '../geometry/area';
import { angleDiff, type Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { GameEngine } from '../engine/GameEngine';
import type { EngineEvent } from '../engine/GameState';
import { latheAngle, worldCentroid, type Piece } from '../engine/rules';
import { BOARD, type LevelDef } from '../levels/levelTypes';
import { dashed } from './WoodRenderer';

const TURN_SECONDS = 0.22;
const SPRING_SECONDS = 0.42;
const NIGHT_PREVIEW = 3;
const LAMP_RADIUS = 1.75;
const LAMP_GLOW = 0xffd9a0;

/** Display pose of a piece (filled in place by `pose`). */
export interface Pose {
  tx: number;
  ty: number;
  rot: number;
}

interface Spring {
  from: Transform;
  /** Plank-frame centroid. */
  lx: number;
  ly: number;
  t: number;
}

let lampTexture: Texture | null = null;

/** Soft white disc (opaque core, feathered rim), shared by the lamp mask and its glow. */
function lamp(): Texture {
  if (lampTexture) return lampTexture;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.6, 'rgba(255,255,255,1)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  lampTexture = Texture.from(c);
  return lampTexture;
}

const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** Overshoots a little before settling: the board springs. */
const easeBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;

export class MechanicsView {
  /** Below the target: conveyor lanes and the night shade. */
  readonly under = new Container();
  /** Above the pieces: mirror line, lathe saw lines and spindle, reflected stroke preview. */
  readonly over = new Container();
  private marks = new Graphics();
  private chuck = new Graphics();
  private live = new Graphics();
  private lanes = new Graphics();
  /** One chevron strip per lane, shifted (not redrawn) as the belt runs. */
  private stripes = new Container();
  private stripeMask = new Graphics();
  private shade = new Graphics();
  private glow: Sprite | null = null;
  private mask: Sprite | null = null;
  private engine: GameEngine | null = null;
  private level: LevelDef | null = null;
  private accent = 0xffffff;
  // night
  private previewLeft = 0;
  private lampAt: Point | null = null;
  private lampDirty = true;
  private lit = true;
  private hintSeen = 0;
  private selSeen: string | null = null;
  private versionSeen = -1;
  // conveyor
  private beltSeen = -1;
  // animations
  private turnT = 1;
  private turnStep = 0;
  private springs = new Map<string, Spring>();
  private liveKey: { a: Point; b: Point; n: number } | null = null;

  constructor() {
    this.under.addChild(this.lanes, this.stripes, this.stripeMask, this.shade);
    this.stripes.mask = this.stripeMask;
    this.over.addChild(this.marks, this.chuck, this.live);
  }

  /** True on night levels (the input controller then reports hover positions). */
  get night(): boolean {
    return !!this.level?.night;
  }

  attach(engine: GameEngine, accent: number) {
    this.engine = engine;
    this.level = engine.level;
    this.accent = accent;
    this.springs.clear();
    this.turnT = 1;
    this.beltSeen = -1;
    this.liveKey = null;
    this.live.clear();
    this.drawMarks();
    this.drawLanes();
    this.setupNight();
  }

  setAccent(accent: number) {
    this.accent = accent;
    if (this.level) this.drawMarks();
  }

  onEvent(e: EngineEvent) {
    if (e.type === 'turned') {
      this.turnT = 0;
      this.turnStep = e.step;
    } else if (e.type === 'cut') {
      for (const s of e.sprung) {
        const p = this.engine?.getPiece(s.id);
        if (!p) continue;
        const [lx, ly] = centroid(p.shape);
        this.springs.set(s.id, { from: s.from, lx, ly, t: 0 });
      }
    } else if (e.type === 'reset') {
      this.previewLeft = this.level?.night?.preview ?? NIGHT_PREVIEW;
      this.springs.clear();
    } else if (e.type === 'history') {
      this.springs.clear();
    }
  }

  /** Night: the lamp follows the pointer (hover, press, drag). */
  moveLamp(p: Point) {
    if (!this.level?.night) return;
    this.lampAt = p;
    this.lampDirty = true;
  }

  /** Display pose: preview or committed transform, plus belt travel and the turn / spring animations. */
  pose(p: Piece, out: Pose) {
    const e = this.engine!;
    const t = e.displayTransform(p);
    out.tx = t.tx;
    out.ty = t.ty;
    out.rot = t.rot;
    if (e.preview.has(p.id)) return;
    out.tx += e.beltDelta(p);
    const s = this.springs.get(p.id);
    if (s) {
      // Centroid travels in a straight line, rotation along the shortest angle, with a springy overshoot.
      // (Warped levels can't be flipped, so the centroid is the same in both placements' frames.)
      const k = easeBack(Math.min(1, s.t / SPRING_SECONDS));
      const f = s.from;
      const rot = f.rot + angleDiff(t.rot, f.rot) * k;
      const r0 = (f.rot * Math.PI) / 180;
      const r1 = (t.rot * Math.PI) / 180;
      const r = (rot * Math.PI) / 180;
      const x0 = s.lx * Math.cos(r0) - s.ly * Math.sin(r0) + f.tx;
      const y0 = s.lx * Math.sin(r0) + s.ly * Math.cos(r0) + f.ty;
      const x1 = s.lx * Math.cos(r1) - s.ly * Math.sin(r1) + out.tx;
      const y1 = s.lx * Math.sin(r1) + s.ly * Math.cos(r1) + out.ty;
      out.rot = rot;
      out.tx = x0 + (x1 - x0) * k - (s.lx * Math.cos(r) - s.ly * Math.sin(r));
      out.ty = y0 + (y1 - y0) * k - (s.lx * Math.sin(r) + s.ly * Math.cos(r));
    }
    if (p.mounted && this.turnT < 1 && this.level?.lathe) {
      const [cx, cy] = this.level.lathe.centre;
      const a = (-this.turnStep * (1 - easeOut(this.turnT / TURN_SECONDS)) * Math.PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const x = out.tx - cx;
      const y = out.ty - cy;
      out.tx = cx + x * ca - y * sa;
      out.ty = cy + x * sa + y * ca;
      out.rot += (a * 180) / Math.PI;
    }
  }

  /** Per frame: advances animations, belt stripes and the night lamp. Returns true when the picture changed. */
  update(dt: number, reducedMotion: boolean, target: Container): boolean {
    const e = this.engine;
    const level = this.level;
    if (!e || !level) return false;
    let dirty = false;
    if (this.turnT < 1) {
      this.turnT = reducedMotion ? 1 : Math.min(TURN_SECONDS, this.turnT + dt);
      if (this.turnT >= TURN_SECONDS) this.turnT = 1;
      dirty = true;
    }
    if (this.springs.size) {
      for (const [id, s] of this.springs) {
        s.t += dt;
        if (reducedMotion || s.t >= SPRING_SECONDS) this.springs.delete(id);
      }
      dirty = true;
    }
    if (level.lathe) {
      let angle = latheAngle(e.rawPieces);
      if (this.turnT < 1) angle -= this.turnStep * (1 - easeOut(this.turnT / TURN_SECONDS));
      if (this.chuck.angle !== angle) {
        this.chuck.angle = angle;
        dirty = true;
      }
    }
    if (level.conveyor && e.beltTime !== this.beltSeen) {
      this.beltSeen = e.beltTime;
      const lanes = level.conveyor.lanes;
      for (let i = 0; i < lanes.length; i++) this.stripes.children[i].position.x = (((lanes[i].speed * e.beltTime) % 1) + 1) % 1;
      dirty = true;
    }
    if (level.mirror && this.drawMirrorPreview()) dirty = true;
    if (level.night && this.updateNight(dt, target)) dirty = true;
    return dirty;
  }

  // ------------------------------------------------------------------ static marks

  private drawMarks() {
    const g = this.marks;
    const level = this.level!;
    const accent = this.accent;
    g.clear();
    this.chuck.clear();
    if (level.mirror) {
      const m = level.mirror;
      const [a, b]: [Point, Point] = 'x' in m ? [[m.x, 0.15], [m.x, BOARD.height - 0.15]] : [[0.15, m.y], [BOARD.width - 0.15, m.y]];
      // A pale glass band with a dashed silvered edge down the middle.
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.16, color: 0xdfe8ef, alpha: 0.22 });
      dashed(g, a, b, 0.3, 0.16);
      g.stroke({ width: 0.045, color: accent, alpha: 0.9, cap: 'round' });
    }
    if (level.lathe) {
      const { centre, saw } = level.lathe;
      for (const [a, b] of saw) {
        g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: 0.12, color: 0x000000, alpha: 0.18 });
        dashed(g, a, b, 0.24, 0.12);
        g.stroke({ width: 0.045, color: accent, alpha: 0.95, cap: 'round' });
        // Blade guard at the start of the line.
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const ux = (b[0] - a[0]) / len;
        const uy = (b[1] - a[1]) / len;
        g.poly([a[0] - uy * 0.22, a[1] + ux * 0.22, a[0] + uy * 0.22, a[1] - ux * 0.22, a[0] + ux * 0.3, a[1] + uy * 0.3], true).fill({ color: accent });
      }
      const [cx, cy] = centre;
      g.circle(cx, cy, 0.3).fill({ color: 0x1a1714, alpha: 0.85 }).stroke({ width: 0.045, color: accent });
      this.chuck.position.set(cx, cy);
      this.chuck.moveTo(0, 0).lineTo(0.24, 0).stroke({ width: 0.07, color: 0xf3efe6, cap: 'round' });
      this.chuck.circle(0, 0, 0.07).fill({ color: 0xf3efe6 });
    }
  }

  /** Lane bands with chevrons pointing along their travel (one unit apart, so a shift of 0..1 loops). */
  private drawLanes() {
    const g = this.lanes;
    g.clear();
    this.stripeMask.clear();
    for (const c of this.stripes.removeChildren()) c.destroy();
    const conveyor = this.level?.conveyor;
    if (!conveyor) return;
    for (const { y, speed } of conveyor.lanes) {
      g.rect(0, y[0], BOARD.width, y[1] - y[0]).fill({ color: 0x000000, alpha: 0.2 });
      g.moveTo(0, y[0]).lineTo(BOARD.width, y[0]).moveTo(0, y[1]).lineTo(BOARD.width, y[1]);
      this.stripeMask.rect(0, y[0], BOARD.width, y[1] - y[0]).fill({ color: 0xffffff });
      const strip = new Graphics();
      const dir = Math.sign(speed);
      const mid = (y[0] + y[1]) / 2;
      const h = Math.min(0.35, (y[1] - y[0]) * 0.2);
      for (let x = -1; x < BOARD.width + 1; x++) strip.moveTo(x - dir * 0.15, mid - h).lineTo(x + dir * 0.15, mid).lineTo(x - dir * 0.15, mid + h);
      strip.stroke({ width: 0.05, color: 0xffffff, alpha: dir ? 0.16 : 0, cap: 'round', join: 'round' });
      this.stripes.addChild(strip);
    }
    g.stroke({ width: 0.05, color: 0x000000, alpha: 0.35 });
  }

  // ------------------------------------------------------------------ mirror preview

  /** The live stroke reflected across the mirror line. Redraws only when the stroke changed. */
  private drawMirrorPreview(): boolean {
    const e = this.engine!;
    const m = this.level!.mirror!;
    const cp = e.cutPreview;
    const n = cp?.path?.length ?? 0;
    const k = this.liveKey;
    if (!cp) {
      if (!k) return false;
      this.liveKey = null;
      this.live.clear();
      return true;
    }
    if (k && k.a === cp.a && k.b[0] === cp.b[0] && k.b[1] === cp.b[1] && k.n === n) return false;
    this.liveKey = { a: cp.a, b: [cp.b[0], cp.b[1]], n };
    const rx = (p: Point) => ('x' in m ? 2 * m.x - p[0] : p[0]);
    const ry = (p: Point) => ('y' in m ? 2 * m.y - p[1] : p[1]);
    const g = this.live;
    g.clear();
    const pts = cp.path ?? [cp.a, cp.b];
    for (let i = 0; i + 1 < pts.length; i++) dashed(g, [rx(pts[i]), ry(pts[i])], [rx(pts[i + 1]), ry(pts[i + 1])], 0.16, 0.1);
    g.stroke({ width: 0.05, color: this.accent, alpha: 0.75, cap: 'round' });
    return true;
  }

  // ------------------------------------------------------------------ night

  private setupNight() {
    const night = this.level?.night;
    this.shade.clear();
    this.glow?.destroy();
    this.mask?.destroy();
    this.glow = this.mask = null;
    this.lit = true;
    if (!night) return;
    this.previewLeft = night.preview ?? NIGHT_PREVIEW;
    this.hintSeen = this.engine!.hintStep;
    this.selSeen = null;
    this.versionSeen = -1;
    this.shade.roundRect(0, 0, BOARD.width, BOARD.height, 0.3).fill({ color: 0x05070c, alpha: 0.5 });
    const d = (night.lamp ?? LAMP_RADIUS) * 2;
    this.glow = new Sprite(lamp());
    this.mask = new Sprite(lamp());
    for (const s of [this.glow, this.mask]) {
      s.anchor.set(0.5);
      s.width = s.height = d;
    }
    this.glow.tint = LAMP_GLOW;
    this.glow.alpha = 0.2;
    this.under.addChild(this.glow, this.mask);
    // Until the first touch, the lamp hangs over the stock.
    this.lampAt = centroid(this.level!.plank.shape);
    this.lampDirty = true;
    this.shade.visible = this.glow.visible = false;
  }

  private updateNight(dt: number, target: Container): boolean {
    const e = this.engine!;
    let dirty = false;
    if (e.hintStep > this.hintSeen) this.previewLeft = this.level!.night!.preview ?? NIGHT_PREVIEW;
    this.hintSeen = e.hintStep;
    if (this.previewLeft > 0) this.previewLeft -= dt;
    // Selecting (or nudging) a piece brings the lamp to it.
    if (e.selectedId && (e.selectedId !== this.selSeen || e.version !== this.versionSeen)) {
      const p = e.rawPieces.find((q) => q.id === e.selectedId);
      if (p && !e.preview.has(p.id)) {
        this.lampAt = worldCentroid(p);
        this.lampDirty = true;
      }
    }
    this.selSeen = e.selectedId;
    this.versionSeen = e.version;
    const lit = e.ghost || e.solved || e.assisted || this.previewLeft > 0;
    if (lit !== this.lit) {
      this.lit = lit;
      target.mask = lit ? null : this.mask;
      this.shade.visible = this.glow!.visible = !lit;
      dirty = true;
    }
    if (this.lampDirty && this.lampAt) {
      this.lampDirty = false;
      this.glow!.position.set(this.lampAt[0], this.lampAt[1]);
      this.mask!.position.set(this.lampAt[0], this.lampAt[1]);
      if (!lit) dirty = true;
    }
    return dirty;
  }
}
