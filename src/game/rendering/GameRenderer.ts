import './pixiSetup';
/**
 * PixiJS renderer for the workbench. Reads engine state every frame (no React involvement),
 * owns layout (uniform board scaling — geometry is never distorted) and coordinate mapping.
 */
import { Application, Container, Graphics, Ticker, UPDATE_PRIORITY } from 'pixi.js';
import { getColorSafe, SAFE, subscribeColorSafe } from '../a11y/colorSafe';
import type { GameEngine } from '../engine/GameEngine';
import type { EngineEvent } from '../engine/GameState';
import { pieceRadius, worldCentroid, type Piece } from '../engine/rules';
import { area } from '../geometry/area';
import { linePolygonChords } from '../geometry/intersections';
import type { Point, Polygon } from '../geometry/types';
import { BOARD } from '../levels/levelTypes';
import { DEFAULT_EQUIPPED, equipped, type Equipped } from '../meta/cosmetics';
import { boardTheme, type BoardTheme } from '../themes/themes';
import { lowPower } from '../platform/power';
import { pickResolution } from '../platform/support';
import { Effects } from './Effects';
import { MechanicsView, type Pose } from './MechanicsView';
import { BoosterOverlays } from './Overlays';
import { SawdustPile } from './SawdustPile';
import { dashed, PieceView, textureOriginFor } from './WoodRenderer';

const BOARD_PAD_PX = 10;
/** Time scale and real-time length of the slow-motion beat when a level is solved. */
const SLOWMO_SCALE = 0.35;
const SLOWMO_SECONDS = 0.4;
/** Combo heat cools after this long without a cut. */
const HEAT_IDLE_SECONDS = 6;
/** A 3-star solve sweeps the sawdust away this long after the solve. */
const SWEEP_DELAY_SECONDS = 0.45;
const SWIPE_PX = 70;
/** Perfect-solve flourish: total length, slow-motion length (real seconds) and peak extra board zoom. */
const FLOURISH_SECONDS = 0.6;
const FLOURISH_ZOOM = 0.035;
/** The ticker stops after this long without a picture change, and restarts on `invalidate()`, input or engine changes. */
const IDLE_STOP_SECONDS = 0.6;
/** DOM event fired on the canvas for every perfect cut (client coordinates of the kerf midpoint). */
export const PERFECT_EVENT = 'cutwise:perfect';
/** DOM event fired on the canvas when the solving moment slows down (the game screen plays the slow-motion sound). */
export const SLOWMO_EVENT = 'cutwise:slowmo';
export interface PerfectDetail {
  x: number;
  y: number;
  combo: number;
}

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
  /** Resting target opacity (1; lower in memory modes). */
  private targetAlpha = 1;
  private shadowLayer = new Container();
  private pieceLayer = new Container();
  private overlay = new Graphics();
  private effects = new Effects();
  private effectsMask = new Graphics();
  private mech = new MechanicsView();
  private boost = new BoosterOverlays();
  private pile = new SawdustPile();
  /** Seconds until the 3-star sawdust sweep starts (0 = none pending). */
  private sweepIn = 0;
  private heatIdle = 0;
  private swipe: { x: number; y: number } | null = null;
  private flourishT = 0;
  /** Reused per piece per frame by `mech.pose`. */
  private pose: Pose = { tx: 0, ty: 0, rot: 0 };
  private views = new Map<string, PieceView>();
  private engine: GameEngine | null = null;
  private syncedVersion = -1;
  private splitAnims = new Map<string, SplitAnim>();
  private textureOrigin: Point = [0, 0];
  private scale = 30;
  private offset: Point = [0, 0];
  private solveFlash = 0;
  private slowmo = 0;
  private bench: Equipped['bench'] = equipped().bench;
  private theme: BoardTheme = boardTheme();
  /** Grid alpha multiplier: the theme's, unless a bench mat replaces the theme's surface. */
  private gridAlpha = 1;
  private unsub: (() => void) | null = null;
  private unsubSafe: (() => void) | null = null;
  /** Colour-safe board (Settings → Accessibility); read from the a11y store, applied live. */
  private safe = getColorSafe();
  private destroyed = false;
  private initialized = false;
  // Render-on-demand bookkeeping. The ticker itself sleeps when nothing changes (see `wake`).
  private needsRender = true;
  private sinceRender = 0;
  private idleFor = 0;
  /** Page hidden (GameCanvas): stay asleep whatever happens. */
  private paused = false;
  private unsubEngine: (() => void) | null = null;
  private hintCache: [Point, Point][] = [];
  private hintVersion = -1;
  private hintStepSeen = -1;
  private ovKey = { on: false, x: 0, y: 0, cx: 0, cy: 0, R: 0 };
  private pointerAt: Point | null = null;
  private draggingWhat: string | null = null;
  reducedMotion = false;

  /** Set by the input controller (live saw guide); wakes the ticker. */
  get pointer(): Point | null {
    return this.pointerAt;
  }
  set pointer(p: Point | null) {
    this.pointerAt = p;
    this.wake();
  }
  get dragging(): string | null {
    return this.draggingWhat;
  }
  set dragging(d: string | null) {
    this.draggingWhat = d;
    this.wake();
  }

  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: pickResolution(globalThis.devicePixelRatio), // 2 on low-memory devices, else 2.5
      preference: ['webgl', 'webgpu'], // webgl first; webgpu only if webgl is unavailable
      powerPreference: 'high-performance',
    });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    this.initialized = true;
    host.appendChild(this.app.canvas);
    // Input is handled by PointerController on the DOM: Pixi's own event system (and the system-ticker
    // listener it adds, which would keep a rAF loop running) is not needed.
    this.app.renderer.events?.setTargetElement(null as unknown as HTMLElement); // null detaches (typed too narrowly)
    this.app.canvas.style.touchAction = 'none';
    this.app.canvas.style.display = 'block';
    this.root.addChild(this.bg, this.pile.layer, this.mech.under, this.targetG, this.shadowLayer, this.pieceLayer, this.mech.over, this.boost.layer, this.overlay, this.effects.layer, this.effectsMask);
    // Keep the saw guide inside the workbench.
    this.effectsMask.rect(0, 0, BOARD.width, BOARD.height).fill({ color: 0xffffff });
    this.effects.layer.mask = this.effectsMask;
    this.app.stage.addChild(this.root);
    this.app.renderer.on('resize', () => this.layout());
    this.layout();
    // Render on demand: drop Pixi's unconditional per-frame render and call it from tick() only
    // when something changed (resize / context restore / periodic safety refresh also trigger it).
    this.app.ticker.remove(this.app.render, this.app);
    this.app.canvas.addEventListener('webglcontextrestored', () => this.invalidate());
    this.app.ticker.add((t) => this.tick(t.deltaMS / 1000), undefined, UPDATE_PRIORITY.LOW);
    this.unsubSafe = subscribeColorSafe((on) => this.setColorSafe(on));
    // Swiping across a solved board sweeps the sawdust away. Passive listeners: they never touch gameplay input.
    const c = this.app.canvas;
    c.addEventListener('pointerdown', this.onSwipeDown, { passive: true });
    c.addEventListener('pointermove', this.onSwipeMove, { passive: true });
    c.addEventListener('pointerup', this.onSwipeEnd, { passive: true });
    c.addEventListener('pointercancel', this.onSwipeEnd, { passive: true });
    // Any pointer activity on the board (drags, the night lamp's hover) may change the picture.
    c.addEventListener('pointerdown', this.wake, { passive: true });
    c.addEventListener('pointermove', this.wake, { passive: true });
    this.wake();
  }

  /**
   * Restart the (sleeping) ticker. The renderer is on demand: tick() renders only when something
   * changed, and stops the ticker after IDLE_STOP_SECONDS without a change, so an idle board costs no frames.
   * Everything that can change the picture calls this: invalidate(), engine changes, pointer input, animations.
   */
  private wake = () => {
    this.idleFor = 0;
    if (!this.initialized || this.destroyed || this.paused) return;
    Ticker.system.start();
    if (!this.app.ticker.started) this.app.ticker.start();
  };

  /** Stop all per-frame work until the next `wake()`. */
  private sleep() {
    this.app.ticker.stop();
    // Only Pixi's scheduler (texture GC) is left on the shared system ticker; nothing needs it while the board is still.
    Ticker.system.stop();
  }

  private onSwipeDown = (ev: PointerEvent) => {
    this.swipe = this.engine?.solved && this.pile.size ? { x: ev.clientX, y: ev.clientY } : null;
  };
  private onSwipeMove = (ev: PointerEvent) => {
    const s = this.swipe;
    if (!s || !this.engine?.solved) return;
    if (Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < SWIPE_PX) return;
    this.swipe = null;
    this.startSweep();
  };
  private onSwipeEnd = () => {
    this.swipe = null;
  };

  private startSweep() {
    this.sweepIn = 0;
    this.pile.sweep(this.reducedMotion);
    this.invalidate();
  }

  /** Debug/test hook: number of sawdust mounds on the board. */
  get pileSize(): number {
    return this.pile.size;
  }

  /** Debug/test hook: is the colour-safe mode active in this renderer? */
  get colorSafe(): boolean {
    return this.safe;
  }

  /** Apply colour-safe mode live: redraws the target, piece overlays, guide and handle once. */
  private setColorSafe(on: boolean) {
    this.safe = on;
    this.effects.setColorSafe(on);
    this.boost.setColorSafe(on);
    for (const v of this.views.values()) v.setColorSafe(on);
    this.setGhost(!!this.engine?.ghost);
    this.ovKey.on = false;
    this.mech.setAccent(on ? SAFE.accent : this.theme.accent);
    if (this.engine) this.drawTarget(this.engine.level.target, this.engine.solved);
    this.invalidate();
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  attach(engine: GameEngine) {
    this.unsub?.();
    this.unsubEngine?.();
    this.engine = engine;
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    this.splitAnims.clear();
    this.pile.clear();
    this.sweepIn = 0;
    this.effects.setHeat(0);
    this.syncedVersion = -1;
    this.hintVersion = -1;
    this.ovKey.on = false;
    this.invalidate();
    const eq = equipped();
    // A non-default bench mat wins over the theme's surface and grid; target and accent colours always come from the theme.
    this.theme = boardTheme();
    const mat = eq.bench !== DEFAULT_EQUIPPED.bench;
    this.bench = mat ? eq.bench : { surface: this.theme.surface, grid: this.theme.grid };
    this.gridAlpha = mat ? 1 : this.theme.gridAlpha;
    this.safe = getColorSafe();
    this.effects.setColorSafe(this.safe);
    this.boost.setColorSafe(this.safe);
    this.effects.applyCosmetics(eq);
    if (this.initialized) this.drawBoard();
    this.setGhost(engine.ghost);
    this.textureOrigin = textureOriginFor(engine.level.plank.shape);
    this.drawTarget(engine.level.target, false);
    this.targetG.mask = null;
    this.mech.attach(engine, this.safe ? SAFE.accent : this.theme.accent);
    this.unsub = engine.onEvent((e) => this.onEngineEvent(e));
    // Every engine change (selection, tool, previews, history) may change the picture.
    this.unsubEngine = engine.subscribe(this.wake);
  }

  /** Ghost look for replay engines: slightly desaturated, translucent wood. */
  private setGhost(on: boolean) {
    // Tint + alpha instead of a filter: crisp at any DPR and no extra render pass.
    this.pieceLayer.alpha = on ? (this.safe ? 0.6 : 0.85) : 1; // colour-safe: clearly translucent, not just tinted
    this.pieceLayer.tint = on ? 0xcfc8bd : 0xffffff;
  }

  // ---- v1.0: booster overlays and the perfect-solve flourish.
  /** Laser Guide booster: highlight one exact cut (board coordinates); null clears it. */
  showLaser(seg: readonly [Point, Point] | null): void {
    this.boost.showLaser(seg);
    this.invalidate();
  }
  /** X-Ray booster: outline where the solution's pieces sit (board coordinates); null clears it. */
  showXray(polys: readonly Polygon[] | null): void {
    this.boost.showXray(polys, this.reducedMotion);
    this.invalidate();
  }
  /** Perfect solve: short slow-motion sawdust burst and board zoom (skipped under reduced motion by the caller). */
  flourish(): void {
    const e = this.engine;
    if (!e || this.reducedMotion || !this.initialized) return;
    this.flourishT = 0.0001;
    this.slowmo = Math.max(this.slowmo, FLOURISH_SECONDS);
    for (const t of e.level.target) {
      let cx = 0;
      let cy = 0;
      for (const [x, y] of t) {
        cx += x / t.length;
        cy += y / t.length;
      }
      this.effects.flourishBurst(cx, cy, Math.sqrt(area(t)) / 2);
    }
    this.wake();
  }

  /** Memory modes: fade the target outline to `alpha` (1 = normal). The solve flash still shows it fully. */
  setTargetAlpha(alpha: number): void {
    this.targetAlpha = Math.min(1, Math.max(0, alpha));
    if (this.solveFlash === 0) this.targetG.alpha = this.targetAlpha;
    this.invalidate();
  }

  /** Request a render on the next tick (for anything that changes the picture outside tick). */
  invalidate() {
    this.needsRender = true;
    this.wake();
  }

  /** Night levels: the lamp follows the pointer (the controller also reports hover). */
  get night(): boolean {
    return this.mech.night;
  }

  moveLamp(p: Point) {
    this.mech.moveLamp(p);
    this.wake();
  }

  private onEngineEvent(e: EngineEvent) {
    this.invalidate();
    this.mech.onEvent(e);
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
      if (!this.engine?.ghost) {
        this.effects.setHeat(e.perfect ? e.combo : 0);
        this.heatIdle = 0;
        if (!lowPower()) {
          let mx = 0;
          let total = 0;
          for (const [ca, cb] of e.chords) {
            mx += (ca[0] + cb[0]) / 2 / e.chords.length;
            total += Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
          }
          this.pile.add(mx, total, this.effects.dustColors);
        }
      }
      for (const [ca, cb] of e.chords) {
        this.effects.burstAlong(ca, cb);
        if (e.perfect) this.effects.perfectAlong(ca, cb);
      }
      if (e.perfect && !this.engine?.ghost) {
        const [x, y] = this.boardToScreen([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        this.canvas.dispatchEvent(new CustomEvent<PerfectDetail>(PERFECT_EVENT, { bubbles: true, detail: { x, y, combo: e.combo } }));
      }
    } else if (e.type === 'solved') {
      this.solveFlash = 0.0001;
      this.drawTarget(this.engine!.level.target, true);
      if (!this.reducedMotion && !lowPower()) {
        this.slowmo = Math.max(this.slowmo, SLOWMO_SECONDS);
        if (!this.engine!.ghost) this.canvas.dispatchEvent(new Event(SLOWMO_EVENT, { bubbles: true }));
      }
      if (this.engine!.result?.stars === 3 && !this.engine!.ghost && this.pile.size) this.sweepIn = SWEEP_DELAY_SECONDS;
      for (const t of this.engine!.level.target) {
        for (let i = 0; i < t.length; i++) this.effects.burstAlong(t[i], t[(i + 1) % t.length]);
        let cx = 0;
        let cy = 0;
        for (const [x, y] of t) {
          cx += x / t.length;
          cy += y / t.length;
        }
        this.effects.shavings(cx, cy, Math.sqrt(area(t)) / 2);
      }
    } else if (e.type === 'reset') {
      this.drawTarget(this.engine!.level.target, false);
      this.pile.clear();
      this.sweepIn = 0;
      this.effects.setHeat(0);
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
    this.ovKey.on = false; // handle size depends on scale
    this.invalidate();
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
    const { surface, grid } = this.bench;
    const k = this.gridAlpha;
    g.roundRect(0, 0, W, H, 0.3).fill({ color: surface });
    for (let x = 1; x < W; x++) g.moveTo(x, 0.2).lineTo(x, H - 0.2);
    for (let y = 1; y < H; y++) g.moveTo(0.2, y).lineTo(W - 0.2, y);
    g.stroke({ width: 1, color: grid, alpha: 0.05 * k, pixelLine: true });
    for (let x = 2; x < W; x += 2) for (let y = 2; y < H; y += 2) g.circle(x, y, 0.035).fill({ color: grid, alpha: 0.12 * k });
    g.roundRect(0, 0, W, H, 0.3).stroke({ width: 0.03, color: grid, alpha: 0.08 * k });
  }

  private drawTarget(target: Polygon[], solved: boolean) {
    const g = this.targetG;
    const safe = this.safe;
    const { targetFill, targetLine } = this.theme;
    // Colour-safe: solved turns blue (not green); the uncovered target gets bold hatching + a heavier dashed edge.
    const fillC = solved ? (safe ? SAFE.solvedFill : 0x3c5a34) : targetFill;
    const lineC = solved ? (safe ? SAFE.solvedLine : 0xb8e0a5) : targetLine;
    const gap = safe ? 0.3 : 0.4;
    g.clear();
    for (const poly of target) {
      const pts = poly.flatMap((p) => [p[0], p[1]]);
      g.poly(pts, true).fill({ color: fillC, alpha: solved ? 0.55 : 0.7 });
      // Diagonal hatching clipped to the silhouette.
      let minS = Infinity;
      let maxS = -Infinity;
      for (const [x, y] of poly) {
        minS = Math.min(minS, x + y);
        maxS = Math.max(maxS, x + y);
      }
      for (let s = Math.ceil(minS / gap) * gap; s < maxS; s += gap) {
        for (const ch of linePolygonChords(poly, [s, 0], [0, s])) g.moveTo(ch.p0[0], ch.p0[1]).lineTo(ch.p1[0], ch.p1[1]);
      }
      g.stroke({ width: safe ? 0.035 : 0.02, color: lineC, alpha: safe ? (solved ? 0.2 : 0.45) : 0.07 });
      for (let i = 0; i < poly.length; i++) dashed(g, poly[i], poly[(i + 1) % poly.length], 0.22, 0.14);
      g.stroke({ width: safe ? 0.07 : 0.045, color: lineC, alpha: safe ? 1 : solved ? 0.9 : 0.6, cap: 'round' });
      for (const [x, y] of poly) g.circle(x, y, safe ? 0.09 : 0.06).fill({ color: lineC, alpha: safe ? 1 : 0.7 });
    }
  }

  // ------------------------------------------------------------------ per-frame

  private syncPieces(engine: GameEngine) {
    const ids = new Set(engine.rawPieces.map((p) => p.id));
    for (const [id, v] of this.views) {
      if (!ids.has(id)) {
        v.destroy();
        this.views.delete(id);
      }
    }
    // A piece cut again mid-spring is gone: drop its animation, or it would keep the board rendering forever.
    for (const id of this.splitAnims.keys()) if (!ids.has(id)) this.splitAnims.delete(id);
    engine.rawPieces.forEach((p, i) => {
      let v = this.views.get(p.id);
      if (!v) {
        v = new PieceView(p, this.textureOrigin, engine.level.plank.shape);
        if (this.safe) v.setColorSafe(true);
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
    // Warped boards can't be turned by hand.
    if (!e || e.tool !== 'move' || !e.selectedId || e.solved || e.level.warp) return null;
    const p = e.rawPieces.find((q) => q.id === e.selectedId);
    if (!p) return null;
    const t = e.displayTransform(p);
    const c = worldCentroid(p, t);
    const r = pieceRadius(p) + 0.75;
    let y = c[1] - r;
    if (y < 0.5) y = c[1] + r;
    return { x: c[0], y, cx: c[0], cy: c[1] };
  }

  /** Redraws the rotate handle only when its inputs changed. Returns true if redrawn. */
  private drawOverlay(): boolean {
    const g = this.overlay;
    let h = this.rotateHandle();
    if (this.dragging === 'piece') h = null;
    const k = this.ovKey;
    if (!h) {
      if (!k.on) return false;
      k.on = false;
      g.clear();
      return true;
    }
    const R = Math.max(0.3, this.px(17));
    const accent = this.safe ? SAFE.accent : this.theme.accent;
    if (k.on && k.x === h.x && k.y === h.y && k.cx === h.cx && k.cy === h.cy && k.R === R) return false;
    k.on = true;
    k.x = h.x;
    k.y = h.y;
    k.cx = h.cx;
    k.cy = h.cy;
    k.R = R;
    g.clear();
    g.moveTo(h.cx, h.cy).lineTo(h.x, h.y).stroke({ width: 0.03, color: accent, alpha: 0.7 });
    g.circle(h.cx, h.cy, 0.07).fill({ color: accent });
    g.circle(h.x + 0.03, h.y + 0.05, R).fill({ color: 0x000000, alpha: 0.3 });
    g.circle(h.x, h.y, R).fill({ color: accent }).stroke({ width: 0.03, color: 0xf3efe6, alpha: 0.9 });
    // Circular arrow glyph.
    const r = R * 0.5;
    g.moveTo(h.x + Math.cos(-Math.PI * 0.85) * r, h.y + Math.sin(-Math.PI * 0.85) * r);
    g.arc(h.x, h.y, r, -Math.PI * 0.85, Math.PI * 0.45).stroke({ width: R * 0.16, color: 0x20211f, cap: 'round' });
    const ex = h.x + Math.cos(Math.PI * 0.45) * r;
    const ey = h.y + Math.sin(Math.PI * 0.45) * r;
    g.poly([ex - R * 0.28, ey - R * 0.02, ex + R * 0.12, ey - R * 0.28, ex + R * 0.1, ey + R * 0.2], true).fill({ color: 0x20211f });
    return true;
  }

  private tick(dt: number) {
    const e = this.engine;
    if (!e) return;
    dt = Math.min(dt, 0.05);
    const realDt = dt;
    if (this.slowmo > 0) {
      this.slowmo -= dt;
      dt *= SLOWMO_SCALE;
    }
    let dirty = this.needsRender;
    if (e.version !== this.syncedVersion) {
      this.syncPieces(e);
      dirty = true;
    }
    // `engine.hintLines` allocates a new array per call: cache by version/hint step.
    if (this.hintVersion !== e.version || this.hintStepSeen !== e.hintStep) {
      this.hintCache = e.hintLines;
      this.hintVersion = e.version;
      this.hintStepSeen = e.hintStep;
    }
    const hint = this.hintCache;
    // Glue shows its first pick like a selection.
    const moveTool = e.tool === 'move' || e.tool === 'glue';

    const pose = this.pose;
    for (const p of e.rawPieces) {
      const v = this.views.get(p.id);
      if (!v) continue;
      const t = e.displayTransform(p);
      this.mech.pose(p, pose);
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
      if (v.setPose(pose.tx + ox, pose.ty + oy, pose.rot, lifted, !!t.flip)) dirty = true;
      if (v.update({ selected: e.selectedId === p.id && moveTool, fitted: e.fitted.has(p.id), solved: e.solved, hintLines: hint })) dirty = true;
    }

    if (this.solveFlash > 0) {
      this.solveFlash += dt;
      this.targetG.alpha = 0.6 + 0.4 * Math.abs(Math.cos(this.solveFlash * 6));
      if (this.solveFlash > 1) {
        this.solveFlash = 0;
        this.targetG.alpha = this.targetAlpha;
      }
      dirty = true;
    }

    if (this.flourishT > 0) {
      this.flourishT += realDt;
      const k = Math.min(1, this.flourishT / FLOURISH_SECONDS);
      // Zoom in and settle back about the board centre; layout() values are restored at the end.
      const z = k >= 1 ? 1 : 1 + FLOURISH_ZOOM * Math.sin(k * Math.PI);
      this.root.scale.set(this.scale * z);
      this.root.position.set(this.offset[0] + (BOARD.width / 2) * this.scale * (1 - z), this.offset[1] + (BOARD.height / 2) * this.scale * (1 - z));
      if (k >= 1) this.flourishT = 0;
      dirty = true;
    }

    if (this.sweepIn > 0) {
      this.sweepIn -= realDt;
      if (this.sweepIn <= 0) this.startSweep();
      dirty = true;
    }
    if (this.pile.update(realDt)) dirty = true;
    if (this.effects.heated && !e.ghost) {
      this.heatIdle += realDt;
      if (this.heatIdle > HEAT_IDLE_SECONDS) {
        this.effects.setHeat(0);
        dirty = true;
      }
    }
    this.effects.reducedMotion = this.reducedMotion;
    this.effects.setCut(e.cutPreview, e.ghost ? e.ghostPointer : this.pointer, dt);
    // A replay animates continuously: re-render every frame while it is attached.
    if (e.ghost) dirty = true;
    this.effects.update(dt);
    if (this.effects.active) dirty = true;
    if (this.drawOverlay()) dirty = true;
    if (this.splitAnims.size) dirty = true;
    if (this.boost.update(realDt, this.reducedMotion)) dirty = true;
    if (this.mech.update(dt, this.reducedMotion, this.targetG)) dirty = true;

    // Safety refresh twice a second so a stale canvas can never persist.
    this.sinceRender += dt;
    if (dirty || this.sinceRender > 0.5) {
      this.needsRender = false;
      this.sinceRender = 0;
      this.app.render();
    }
    // Sleep once the picture has been still for a while. Kept awake: a running conveyor (the belt is
    // advanced from outside, without engine events) and combo heat, whose cool-down is timed here.
    this.idleFor = dirty ? 0 : this.idleFor + realDt;
    const busy = (!!e.level.conveyor && !e.solved) || (this.effects.heated && !e.ghost);
    if (this.idleFor > IDLE_STOP_SECONDS && !busy) this.sleep();
  }

  /** Debug/test hook: is the ticker running (false while the board is idle)? */
  get awake(): boolean {
    return this.initialized && this.app.ticker.started;
  }

  pause() {
    this.paused = true;
    if (this.initialized) this.sleep();
  }

  resume() {
    this.paused = false;
    this.invalidate();
  }

  emitDust(p: Point, n: number) {
    this.effects.emitDust(p[0], p[1], n, 0.6);
    this.wake();
  }

  /** For automated tests: board→client mapping of a plank-frame point on a piece. */
  debugPieceList(): Piece[] {
    return this.engine?.pieces ?? [];
  }

  destroy() {
    this.destroyed = true;
    this.unsub?.();
    this.unsubEngine?.();
    this.unsubSafe?.();
    // Leave Pixi's shared system ticker as we found it (other Pixi users, e.g. a later board).
    Ticker.system.start();
    if (this.initialized) {
      const c = this.app.canvas;
      c.removeEventListener('pointerdown', this.onSwipeDown);
      c.removeEventListener('pointermove', this.onSwipeMove);
      c.removeEventListener('pointerup', this.onSwipeEnd);
      c.removeEventListener('pointercancel', this.onSwipeEnd);
      c.removeEventListener('pointerdown', this.wake);
      c.removeEventListener('pointermove', this.wake);
    }
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    if (this.initialized) this.app.destroy(true, { children: true });
  }
}
