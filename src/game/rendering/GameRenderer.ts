/**
 * PixiJS renderer for the workbench. Reads engine state every frame (no React involvement),
 * owns layout (uniform board scaling — geometry is never distorted) and coordinate mapping.
 */
import { Application, Container, Graphics } from 'pixi.js';
import type { GameEngine } from '../engine/GameEngine';
import type { EngineEvent } from '../engine/GameState';
import { pieceRadius, worldCentroid, type Piece } from '../engine/rules';
import { linePolygonChords } from '../geometry/intersections';
import type { Point, Polygon } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { Effects } from './Effects';
import { dashed, PieceView, textureOriginFor } from './WoodRenderer';

const BOARD_PAD_PX = 10;

interface SplitAnim {
  nx: number;
  ny: number;
  t: number;
}

export interface RotateHandle {
  x: number;
  y: number;
  cx: number;
  cy: number;
}

export class GameRenderer {
  readonly app = new Application();
  private root = new Container();
  private bg = new Graphics();
  private targetG = new Graphics();
  private shadowLayer = new Container();
  private pieceLayer = new Container();
  private overlay = new Graphics();
  private effects = new Effects();
  private effectsMask = new Graphics();
  private views = new Map<string, PieceView>();
  private engine: GameEngine | null = null;
  private syncedVersion = -1;
  private splitAnims = new Map<string, SplitAnim>();
  private textureOrigin: Point = [0, 0];
  private scale = 30;
  private offset: Point = [0, 0];
  private solveFlash = 0;
  private unsub: (() => void) | null = null;
  private destroyed = false;
  private initialized = false;
  /** Set by the input controller. */
  pointer: Point | null = null;
  dragging: string | null = null;
  reducedMotion = false;

  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2.5),
      preference: 'webgl',
      powerPreference: 'high-performance',
    });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    this.initialized = true;
    host.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';
    this.app.canvas.style.display = 'block';
    this.root.addChild(this.bg, this.targetG, this.shadowLayer, this.pieceLayer, this.overlay, this.effects.layer, this.effectsMask);
    // Keep the saw guide inside the workbench.
    this.effectsMask.rect(0, 0, BOARD.width, BOARD.height).fill({ color: 0xffffff });
    this.effects.layer.mask = this.effectsMask;
    this.app.stage.addChild(this.root);
    this.app.renderer.on('resize', () => this.layout());
    this.layout();
    this.app.ticker.add((t) => this.tick(t.deltaMS / 1000));
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  attach(engine: GameEngine) {
    this.unsub?.();
    this.engine = engine;
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    this.splitAnims.clear();
    this.syncedVersion = -1;
    this.textureOrigin = textureOriginFor(engine.level.plank.shape);
    this.drawTarget(engine.level.target, false);
    this.unsub = engine.onEvent((e) => this.onEngineEvent(e));
  }

  private onEngineEvent(e: EngineEvent) {
    if (e.type === 'cut') {
      const [a, b] = e.chords[0] ?? [
        [0, 0],
        [1, 0],
      ];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      for (const id of e.newPieceIds) {
        const p = this.engine?.getPiece(id);
        if (!p) continue;
        const c = worldCentroid(p);
        const side = (c[0] - a[0]) * nx + (c[1] - a[1]) * ny >= 0 ? 1 : -1;
        this.splitAnims.set(id, { nx: nx * side, ny: ny * side, t: 0 });
      }
      for (const [ca, cb] of e.chords) this.effects.burstAlong(ca, cb);
    } else if (e.type === 'solved') {
      this.solveFlash = 0.0001;
      this.drawTarget(this.engine!.level.target, true);
      for (const t of this.engine!.level.target) {
        for (let i = 0; i < t.length; i++) this.effects.burstAlong(t[i], t[(i + 1) % t.length]);
      }
    } else if (e.type === 'reset') {
      this.drawTarget(this.engine!.level.target, false);
    }
  }

  // ------------------------------------------------------------------ layout & mapping

  private layout() {
    if (!this.initialized) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.scale = Math.max(4, Math.min((w - BOARD_PAD_PX * 2) / BOARD.width, (h - BOARD_PAD_PX * 2) / BOARD.height));
    this.offset = [(w - BOARD.width * this.scale) / 2, (h - BOARD.height * this.scale) / 2];
    this.root.scale.set(this.scale);
    this.root.position.set(this.offset[0], this.offset[1]);
    this.drawBoard();
  }

  /** Client (CSS px) → board units. */
  screenToBoard(clientX: number, clientY: number): Point {
    const r = this.app.canvas.getBoundingClientRect();
    return [(clientX - r.left - this.offset[0]) / this.scale, (clientY - r.top - this.offset[1]) / this.scale];
  }

  boardToScreen(p: Point): Point {
    const r = this.app.canvas.getBoundingClientRect();
    return [p[0] * this.scale + this.offset[0] + r.left, p[1] * this.scale + this.offset[1] + r.top];
  }

  /** Convert CSS pixels to board units at the current zoom. */
  px(n: number): number {
    return n / this.scale;
  }

  // ------------------------------------------------------------------ static layers

  private drawBoard() {
    const g = this.bg;
    g.clear();
    const W = BOARD.width;
    const H = BOARD.height;
    g.roundRect(-0.15, -0.1, W + 0.3, H + 0.3, 0.35).fill({ color: 0x000000, alpha: 0.25 });
    g.roundRect(0, 0, W, H, 0.3).fill({ color: 0x2a2b27 });
    for (let x = 1; x < W; x++) g.moveTo(x, 0.2).lineTo(x, H - 0.2);
    for (let y = 1; y < H; y++) g.moveTo(0.2, y).lineTo(W - 0.2, y);
    g.stroke({ width: 1, color: 0xf3efe6, alpha: 0.05, pixelLine: true });
    for (let x = 2; x < W; x += 2) for (let y = 2; y < H; y += 2) g.circle(x, y, 0.035).fill({ color: 0xf3efe6, alpha: 0.12 });
    g.roundRect(0, 0, W, H, 0.3).stroke({ width: 0.03, color: 0xf3efe6, alpha: 0.08 });
  }

  private drawTarget(target: Polygon[], solved: boolean) {
    const g = this.targetG;
    g.clear();
    for (const poly of target) {
      const pts = poly.flatMap((p) => [p[0], p[1]]);
      g.poly(pts, true).fill({ color: solved ? 0x3c5a34 : 0x151614, alpha: solved ? 0.55 : 0.7 });
      // Diagonal hatching clipped to the silhouette.
      let minS = Infinity;
      let maxS = -Infinity;
      for (const [x, y] of poly) {
        minS = Math.min(minS, x + y);
        maxS = Math.max(maxS, x + y);
      }
      for (let s = Math.ceil(minS / 0.4) * 0.4; s < maxS; s += 0.4) {
        for (const ch of linePolygonChords(poly, [s, 0], [0, s])) g.moveTo(ch.p0[0], ch.p0[1]).lineTo(ch.p1[0], ch.p1[1]);
      }
      g.stroke({ width: 0.02, color: solved ? 0xb8e0a5 : 0xf3efe6, alpha: 0.07 });
      for (let i = 0; i < poly.length; i++) dashed(g, poly[i], poly[(i + 1) % poly.length], 0.22, 0.14);
      g.stroke({ width: 0.045, color: solved ? 0xb8e0a5 : 0xf3efe6, alpha: solved ? 0.9 : 0.6, cap: 'round' });
      for (const [x, y] of poly) g.circle(x, y, 0.06).fill({ color: solved ? 0xb8e0a5 : 0xf3efe6, alpha: 0.7 });
    }
  }

  // ------------------------------------------------------------------ per-frame

  private syncPieces(engine: GameEngine) {
    const ids = new Set(engine.pieces.map((p) => p.id));
    for (const [id, v] of this.views) {
      if (!ids.has(id)) {
        v.destroy();
        this.views.delete(id);
      }
    }
    engine.pieces.forEach((p, i) => {
      let v = this.views.get(p.id);
      if (!v) {
        v = new PieceView(p, this.textureOrigin);
        this.views.set(p.id, v);
        this.pieceLayer.addChild(v.container);
        this.shadowLayer.addChild(v.under);
      }
      this.pieceLayer.setChildIndex(v.container, i);
      this.shadowLayer.setChildIndex(v.under, i);
    });
    this.syncedVersion = engine.version;
  }

  rotateHandle(): RotateHandle | null {
    const e = this.engine;
    if (!e || e.tool !== 'move' || !e.selectedId || e.solved) return null;
    const p = e.getPiece(e.selectedId);
    if (!p) return null;
    const t = e.displayTransform(p);
    const c = worldCentroid(p, t);
    const r = pieceRadius(p) + 0.75;
    let y = c[1] - r;
    if (y < 0.5) y = c[1] + r;
    return { x: c[0], y, cx: c[0], cy: c[1] };
  }

  private drawOverlay() {
    const g = this.overlay;
    g.clear();
    const h = this.rotateHandle();
    if (!h || this.dragging === 'piece') return;
    g.moveTo(h.cx, h.cy).lineTo(h.x, h.y).stroke({ width: 0.03, color: 0xd98245, alpha: 0.7 });
    g.circle(h.cx, h.cy, 0.07).fill({ color: 0xd98245 });
    const R = Math.max(0.3, this.px(17));
    g.circle(h.x + 0.03, h.y + 0.05, R).fill({ color: 0x000000, alpha: 0.3 });
    g.circle(h.x, h.y, R).fill({ color: 0xd98245 }).stroke({ width: 0.03, color: 0xf3efe6, alpha: 0.9 });
    // Circular arrow glyph.
    const r = R * 0.5;
    g.moveTo(h.x + Math.cos(-Math.PI * 0.85) * r, h.y + Math.sin(-Math.PI * 0.85) * r);
    g.arc(h.x, h.y, r, -Math.PI * 0.85, Math.PI * 0.45).stroke({ width: R * 0.16, color: 0x20211f, cap: 'round' });
    const ex = h.x + Math.cos(Math.PI * 0.45) * r;
    const ey = h.y + Math.sin(Math.PI * 0.45) * r;
    g.poly([ex - R * 0.28, ey - R * 0.02, ex + R * 0.12, ey - R * 0.28, ex + R * 0.1, ey + R * 0.2], true).fill({ color: 0x20211f });
  }

  private tick(dt: number) {
    const e = this.engine;
    if (!e) return;
    dt = Math.min(dt, 0.05);
    if (e.version !== this.syncedVersion) this.syncPieces(e);
    const hint = e.hintLines;

    for (const p of e.pieces) {
      const v = this.views.get(p.id);
      if (!v) continue;
      const t = e.displayTransform(p);
      let ox = 0;
      let oy = 0;
      const anim = this.splitAnims.get(p.id);
      if (anim) {
        anim.t += dt;
        const d = 0.38;
        if (anim.t >= d || this.reducedMotion) this.splitAnims.delete(p.id);
        else {
          // Spring out and settle back: purely visual, state is exact.
          const k = anim.t / d;
          const amp = Math.sin(k * Math.PI) * (1 - k) * 0.5;
          ox = anim.nx * amp;
          oy = anim.ny * amp;
        }
      }
      const lifted = this.dragging === 'piece' && e.selectedId === p.id;
      v.container.position.set(t.tx + ox, t.ty + oy);
      v.container.angle = t.rot;
      v.under.position.set(t.tx + ox, t.ty + oy);
      v.under.angle = t.rot;
      const [shadow, side] = v.under.children;
      // Offsets are world-aligned: counter-rotate them into the piece frame.
      const rad = (-t.rot * Math.PI) / 180;
      const so = lifted ? [0.22, 0.38] : [0.08, 0.14];
      const sd = lifted ? [0.07, 0.11] : [0.035, 0.06];
      shadow.position.set(so[0] * Math.cos(rad) - so[1] * Math.sin(rad), so[0] * Math.sin(rad) + so[1] * Math.cos(rad));
      side.position.set(sd[0] * Math.cos(rad) - sd[1] * Math.sin(rad), sd[0] * Math.sin(rad) + sd[1] * Math.cos(rad));
      shadow.alpha = lifted ? 0.75 : 1;
      v.update({
        selected: e.selectedId === p.id && e.tool === 'move',
        fitted: e.fitted.has(p.id),
        solved: e.solved,
        hintLines: hint,
      });
    }

    if (this.solveFlash > 0) {
      this.solveFlash += dt;
      this.targetG.alpha = 0.6 + 0.4 * Math.abs(Math.cos(this.solveFlash * 6));
      if (this.solveFlash > 1) {
        this.solveFlash = 0;
        this.targetG.alpha = 1;
      }
    }

    this.effects.reducedMotion = this.reducedMotion;
    this.effects.setCut(e.cutPreview, this.pointer, dt);
    this.effects.update(dt);
    this.drawOverlay();
  }

  pause() {
    if (this.initialized) this.app.ticker.stop();
  }

  resume() {
    if (this.initialized) this.app.ticker.start();
  }

  emitDust(p: Point, n: number) {
    this.effects.emitDust(p[0], p[1], n, 0.6);
  }

  /** For automated tests: board→client mapping of a plank-frame point on a piece. */
  debugPieceList(): Piece[] {
    return this.engine?.pieces ?? [];
  }

  destroy() {
    this.destroyed = true;
    this.unsub?.();
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    if (this.initialized) this.app.destroy(true, { children: true });
  }
}
