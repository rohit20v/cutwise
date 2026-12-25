/**
 * Unified mouse/touch/pen input via Pointer Events.
 *
 * Saw tool:   press → drag → release executes a straight cut (live, snapped preview).
 * Move tool:  one finger drags a piece; the round handle rotates it (15° ratchet);
 *             two fingers rotate + move together; double-tap turns a piece 90°.
 *
 * Talks to the engine and renderer only — never to React — so pointer moves cause no
 * React renders.
 */
import type { GameEngine } from '../engine/GameEngine';
import { hitTestPieces, snapAngle, snapCutLine, worldCentroid } from '../engine/rules';
import { dist } from '../geometry/polygon';
import { rotateAbout, translateTransform, type Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { GameRenderer } from '../rendering/GameRenderer';
import { audio } from '../audio/AudioManager';
import { haptics } from '../platform/haptics';

const SNAP_PX = 18;
const CUT_SNAP_PX = 16;
const TAP_SLOP_PX = 8;
const DOUBLE_TAP_MS = 320;

type Gesture =
  | { kind: 'none' }
  | { kind: 'cut'; pointerId: number; start: Point; last: Point; lastTime: number; speed: number }
  | { kind: 'drag'; pointerId: number; id: string; start: Point; startT: Transform; moved: boolean; startClient: Point }
  | { kind: 'rotate'; pointerId: number; id: string; startAngle: number; startT: Transform; pivot: Point; lastStep: number }
  | { kind: 'pinch'; id: string; ids: [number, number]; startT: Transform; startMid: Point; startAngle: number };

export interface ControllerOptions {
  snapping: () => boolean;
}

export class PointerController {
  private gesture: Gesture = { kind: 'none' };
  private pointers = new Map<number, Point>();
  private lastTap: { id: string; time: number } | null = null;
  private readonly el: HTMLCanvasElement;
  private readonly engine: GameEngine;
  private readonly renderer: GameRenderer;
  private readonly opts: ControllerOptions;

  constructor(engine: GameEngine, renderer: GameRenderer, opts: ControllerOptions) {
    this.engine = engine;
    this.renderer = renderer;
    this.opts = opts;
    this.el = renderer.canvas;
    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointermove', this.onMove);
    this.el.addEventListener('pointerup', this.onUp);
    this.el.addEventListener('pointercancel', this.onCancel);
    this.el.addEventListener('lostpointercapture', this.onLost);
    this.el.addEventListener('contextmenu', this.prevent);
  }

  destroy() {
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onCancel);
    this.el.removeEventListener('lostpointercapture', this.onLost);
    this.el.removeEventListener('contextmenu', this.prevent);
    audio.sawStop();
  }

  /** Abort any gesture (e.g. app lost focus). */
  cancel() {
    const g = this.gesture;
    if (g.kind === 'drag' || g.kind === 'rotate' || g.kind === 'pinch') this.engine.clearPreview(g.id);
    this.engine.setCutPreview(null);
    this.renderer.pointer = null;
    this.renderer.dragging = null;
    this.pointers.clear();
    this.gesture = { kind: 'none' };
    audio.sawStop();
  }

  private prevent = (e: Event) => e.preventDefault();

  private pos(e: PointerEvent): Point {
    return this.renderer.screenToBoard(e.clientX, e.clientY);
  }

  private onDown = (e: PointerEvent) => {
    e.preventDefault();
    audio.unlock();
    if (this.engine.solved) return;
    const p = this.pos(e);
    this.pointers.set(e.pointerId, p);
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    const g = this.gesture;
    // Second finger on an active drag → pinch-rotate.
    if (g.kind === 'drag' && this.pointers.size === 2) {
      const ids = [...this.pointers.keys()] as [number, number];
      const [p1, p2] = ids.map((id) => this.pointers.get(id)!);
      const piece = this.engine.getPiece(g.id);
      if (!piece) return;
      const cur = this.engine.displayTransform(piece);
      this.gesture = {
        kind: 'pinch',
        id: g.id,
        ids,
        startT: cur,
        startMid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2],
        startAngle: Math.atan2(p2[1] - p1[1], p2[0] - p1[0]),
      };
      return;
    }
    if (g.kind !== 'none') return;

    if (this.engine.tool === 'saw') {
      this.gesture = { kind: 'cut', pointerId: e.pointerId, start: p, last: p, lastTime: performance.now(), speed: 0 };
      this.renderer.pointer = p;
      this.engine.setCutPreview({ a: p, b: p, locked: [] });
      audio.sawStart();
      return;
    }

    // Move tool: rotation handle first.
    const h = this.renderer.rotateHandle();
    if (h && dist(p, [h.x, h.y]) <= Math.max(0.45, this.renderer.px(26)) && this.engine.selectedId) {
      const piece = this.engine.getPiece(this.engine.selectedId);
      if (piece) {
        const pivot = worldCentroid(piece);
        this.gesture = {
          kind: 'rotate',
          pointerId: e.pointerId,
          id: piece.id,
          startAngle: Math.atan2(p[1] - pivot[1], p[0] - pivot[0]),
          startT: piece.transform,
          pivot,
          lastStep: 0,
        };
        this.renderer.dragging = 'rotate';
        haptics.impact('light');
        return;
      }
    }

    const hit = hitTestPieces(this.engine.pieces, p, this.renderer.px(6));
    if (!hit) {
      this.engine.select(null);
      return;
    }
    this.engine.select(hit.id);
    this.gesture = {
      kind: 'drag',
      pointerId: e.pointerId,
      id: hit.id,
      start: p,
      startT: hit.transform,
      moved: false,
      startClient: [e.clientX, e.clientY],
    };
    audio.play('pickup');
  };

  private onMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.pos(e);
    this.pointers.set(e.pointerId, p);
    const g = this.gesture;

    if (g.kind === 'cut' && e.pointerId === g.pointerId) {
      const now = performance.now();
      const dtS = Math.max(1, now - g.lastTime) / 1000;
      const v = dist(p, g.last) / dtS;
      g.speed = g.speed * 0.8 + v * 0.2;
      g.last = p;
      g.lastTime = now;
      this.renderer.pointer = p;
      const snapped = this.opts.snapping()
        ? snapCutLine(this.engine.pieces, g.start, p, this.renderer.px(CUT_SNAP_PX))
        : { a: g.start, b: p, locked: [] };
      this.engine.setCutPreview({ a: snapped.a, b: snapped.b, locked: snapped.locked });
      const over = !!hitTestPieces(this.engine.pieces, p);
      audio.sawUpdate(Math.min(1, g.speed / 25), over);
      if (over && v > 2 && Math.random() < 0.6) this.renderer.emitDust(p, 1);
      return;
    }

    if (g.kind === 'drag' && e.pointerId === g.pointerId) {
      if (!g.moved && dist([e.clientX, e.clientY], g.startClient) < TAP_SLOP_PX) return;
      if (!g.moved) {
        g.moved = true;
        this.renderer.dragging = 'piece';
      }
      this.engine.setPreview(g.id, translateTransform(g.startT, p[0] - g.start[0], p[1] - g.start[1]));
      return;
    }

    if (g.kind === 'rotate' && e.pointerId === g.pointerId) {
      const ang = Math.atan2(p[1] - g.pivot[1], p[0] - g.pivot[0]);
      const deltaDeg = ((ang - g.startAngle) * 180) / Math.PI;
      const step = snapAngle(deltaDeg, 15);
      if (step !== g.lastStep) {
        g.lastStep = step;
        audio.play('tick');
        haptics.impact('light');
      }
      this.engine.setPreview(g.id, rotateAbout(g.startT, step, g.pivot));
      return;
    }

    if (g.kind === 'pinch') {
      const p1 = this.pointers.get(g.ids[0]);
      const p2 = this.pointers.get(g.ids[1]);
      if (!p1 || !p2) return;
      const mid: Point = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
      const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
      const deltaDeg = ((ang - g.startAngle) * 180) / Math.PI;
      const t = translateTransform(rotateAbout(g.startT, deltaDeg, g.startMid), mid[0] - g.startMid[0], mid[1] - g.startMid[1]);
      this.engine.setPreview(g.id, t);
      this.renderer.dragging = 'piece';
    }
  };

  private onUp = (e: PointerEvent) => {
    const g = this.gesture;
    const p = this.pointers.get(e.pointerId) ?? this.pos(e);
    this.pointers.delete(e.pointerId);
    const snapR = this.renderer.px(SNAP_PX);

    if (g.kind === 'cut' && e.pointerId === g.pointerId) {
      audio.sawStop();
      this.renderer.pointer = null;
      const end = this.pos(e);
      const snapped = this.opts.snapping()
        ? snapCutLine(this.engine.pieces, g.start, end, this.renderer.px(CUT_SNAP_PX))
        : { a: g.start, b: end, locked: [] };
      const res = this.engine.tryCut(snapped.a, snapped.b, Math.max(0.15, this.renderer.px(CUT_SNAP_PX)));
      if (res.ok) {
        audio.play('cut');
        haptics.impact('medium');
      } else if (res.reason !== 'too-short') {
        audio.play('reject');
        haptics.notify('warning');
      }
      this.gesture = { kind: 'none' };
      return;
    }

    if (g.kind === 'drag' && e.pointerId === g.pointerId) {
      this.renderer.dragging = null;
      this.gesture = { kind: 'none' };
      if (!g.moved) {
        this.engine.clearPreview(g.id);
        // Double-tap turns the piece 90°.
        const now = performance.now();
        if (this.lastTap && this.lastTap.id === g.id && now - this.lastTap.time < DOUBLE_TAP_MS) {
          this.lastTap = null;
          this.engine.rotatePiece(g.id, 90, snapR);
          audio.play('tick');
        } else {
          this.lastTap = { id: g.id, time: now };
        }
        return;
      }
      const t = translateTransform(g.startT, p[0] - g.start[0], p[1] - g.start[1]);
      this.engine.commitTransform(g.id, t, snapR);
      return;
    }

    if (g.kind === 'rotate' && e.pointerId === g.pointerId) {
      this.renderer.dragging = null;
      this.gesture = { kind: 'none' };
      const piece = this.engine.getPiece(g.id);
      const t = piece ? this.engine.displayTransform(piece) : g.startT;
      this.engine.commitTransform(g.id, t, snapR);
      return;
    }

    if (g.kind === 'pinch') {
      // Lifting one finger commits; the remaining finger does nothing until re-pressed.
      const piece = this.engine.getPiece(g.id);
      const t = piece ? this.engine.displayTransform(piece) : g.startT;
      this.renderer.dragging = null;
      this.gesture = { kind: 'none' };
      this.pointers.clear();
      this.engine.commitTransform(g.id, t, snapR);
    }
  };

  private onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    this.cancel();
  };

  private onLost = (e: PointerEvent) => {
    // If capture was lost without an up event, treat as cancel for that pointer.
    if (this.pointers.has(e.pointerId)) this.onCancel(e);
  };
}
