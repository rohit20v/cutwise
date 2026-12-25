/**
 * Ghost replay: drives a FRESH GameEngine through a list of steps over time. Pure TS, no timers:
 * the host calls `update(dt)` each frame. The player's real engine is never touched.
 */
import { centroid } from '../geometry/area';
import { angleDiff, applyTransform, type Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { LevelDef } from '../levels/levelTypes';
import { GameEngine } from './GameEngine';
import type { ReplayAction } from './GameState';
import { findPieceByPlankPoint, placeByAnchor } from './rules';

export type ReplayStep =
  | ReplayAction
  /** Solution move, resolved lazily against the replay engine's pieces. */
  | { type: 'move'; pick: Point; rotate?: number; anchor: Point; to: Point };

export interface ReplayOptions {
  reducedMotion?: boolean;
}

/** Turn the level's authored solution into replay steps. */
export function stepsFromSolution(level: LevelDef): ReplayStep[] {
  return level.solution.map((s): ReplayStep => (s.type === 'cut' ? { type: 'cut', a: s.from, b: s.to } : s));
}

const ease = (k: number) => 1 - (1 - k) ** 3;

interface Active {
  step: ReplayStep;
  t: number;
  dur: number;
  // place only
  pieceId?: string;
  from?: Transform;
  to?: Transform;
}

export class ReplayPlayer {
  readonly engine: GameEngine;
  /** Saw blade position while cutting (also mirrored to `engine.ghostPointer`). */
  pointer: Point | null = null;
  private i = 0;
  private active: Active | null = null;
  private wait: number;
  private finished = false;
  private readonly cutDur: number;
  private readonly placeDur: number;
  private readonly pause: number;
  private readonly linger: number;

  private readonly steps: readonly ReplayStep[];
  private lingering = false;

  constructor(level: LevelDef, steps: readonly ReplayStep[], opts: ReplayOptions = {}) {
    this.steps = steps;
    this.engine = new GameEngine(level);
    this.engine.ghost = true;
    const rm = !!opts.reducedMotion;
    this.cutDur = rm ? 0.05 : 0.55;
    this.placeDur = rm ? 0.05 : 0.5;
    this.pause = rm ? 0.12 : 0.35;
    this.linger = rm ? 0.4 : 1.0;
    this.wait = rm ? 0.15 : 0.5;
    if (!steps.length) this.finished = true;
  }

  get done(): boolean {
    return this.finished;
  }

  update(dt: number) {
    if (this.finished) return;
    let left = dt;
    while (left > 0 && !this.finished) {
      if (this.wait > 0) {
        const d = Math.min(this.wait, left);
        this.wait -= d;
        left -= d;
        continue;
      }
      if (!this.active) {
        if (this.i >= this.steps.length) {
          // Linger on the finished assembly once, then report done.
          if (this.lingering) this.finished = true;
          else {
            this.lingering = true;
            this.wait = this.linger;
          }
          continue;
        }
        if (!this.begin(this.steps[this.i++])) continue;
      }
      const a = this.active!;
      const d = Math.min(a.dur - a.t, left);
      a.t += d;
      left -= d;
      this.apply(a);
      if (a.t >= a.dur) {
        this.complete(a);
        this.active = null;
        this.wait = this.pause;
      }
    }
  }

  /** Jump to the end state instantly. */
  skip() {
    if (this.active) {
      this.complete(this.active);
      this.active = null;
    }
    while (this.i < this.steps.length) {
      const step = this.steps[this.i++];
      if (this.begin(step) && this.active) {
        this.complete(this.active);
        this.active = null;
      }
    }
    this.i = this.steps.length;
    this.engine.cutPreview = null;
    this.engine.ghostPointer = null;
    this.pointer = null;
    this.finished = true;
  }

  // ------------------------------------------------------------------ internals

  /** Prepare a step; returns false when it was unusable (skipped). */
  private begin(step: ReplayStep): boolean {
    const e = this.engine;
    if (step.type === 'cut') {
      e.setTool('saw');
      this.active = { step, t: 0, dur: this.cutDur };
      return true;
    }
    let pieceId: string;
    let to: Transform;
    if (step.type === 'move') {
      const piece = findPieceByPlankPoint(e.pieces, step.pick);
      if (!piece) return false;
      pieceId = piece.id;
      to = placeByAnchor(step.rotate ?? 0, step.anchor, step.to);
    } else {
      pieceId = step.pieceId;
      to = step.transform;
    }
    const piece = e.getPiece(pieceId);
    if (!piece) return false;
    e.setTool('move');
    this.active = { step, t: 0, dur: this.placeDur, pieceId, from: piece.transform, to };
    return true;
  }

  private apply(a: Active) {
    const e = this.engine;
    const k = a.dur > 0 ? Math.min(1, a.t / a.dur) : 1;
    if (a.step.type === 'cut') {
      const { a: p0, b: p1 } = a.step;
      const k2 = ease(k);
      const at: Point = [p0[0] + (p1[0] - p0[0]) * k2, p0[1] + (p1[1] - p0[1]) * k2];
      this.pointer = at;
      e.ghostPointer = at;
      e.cutPreview = { a: p0, b: at, locked: [] };
      return;
    }
    const piece = e.getPiece(a.pieceId!);
    if (!piece) return;
    e.setPreview(piece.id, this.interp(piece.shape, a.from!, a.to!, ease(k)));
  }

  private complete(a: Active) {
    const e = this.engine;
    this.pointer = null;
    e.ghostPointer = null;
    if (a.step.type === 'cut') {
      e.cutPreview = null;
      e.tryCut(a.step.a, a.step.b, a.step.extension);
    } else {
      e.clearPreview(a.pieceId!);
      e.commitTransform(a.pieceId!, a.to!, 0, { snapRotation: false });
    }
  }

  /** Move the centroid in a straight line and rotate along the shortest angle. */
  private interp(shape: Parameters<typeof centroid>[0], from: Transform, to: Transform, k: number): Transform {
    const c = centroid(shape);
    const c0 = applyTransform(from, c);
    const c1 = applyTransform(to, c);
    const rot = from.rot + angleDiff(to.rot, from.rot) * k;
    return placeByAnchor(rot, c, [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k]);
  }
}
