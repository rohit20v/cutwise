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
import type { CutPreview } from './GameEngine';
import { findPieceByPlankPoint, hitTestPieces, placeByAnchor } from './rules';
import { SOLUTION_TAP_RADIUS } from './solutionRunner';

export type ReplayStep =
  | ReplayAction
  /** Solution move, resolved lazily against the replay engine's pieces. */
  | { type: 'move'; pick: Point; rotate?: number; flip?: boolean; anchor: Point; to: Point }
  /** Solution glue: the pieces under world points a and b, resolved lazily. */
  | { type: 'glue-at'; a: Point; b: Point };

export interface ReplayOptions {
  reducedMotion?: boolean;
}

/** Turn the level's authored solution into replay steps. */
export function stepsFromSolution(level: LevelDef): ReplayStep[] {
  return level.solution.flatMap((s): ReplayStep[] => {
    switch (s.type) {
      case 'cut':
        return [{ type: 'cut', a: s.from, b: s.to }];
      case 'chisel':
        return [{ type: 'chisel', at: s.at, radius: SOLUTION_TAP_RADIUS }];
      case 'glue':
        return [{ type: 'glue-at', a: s.a, b: s.b }];
      case 'turn':
        return Array.from({ length: s.times ?? 1 }, () => ({ type: 'turn' }) as const);
      default:
        return [s];
    }
  });
}

/** Belt waits replay this many times faster than real time. */
const WAIT_SPEED = 3;

const ease = (k: number) => 1 - (1 - k) ** 3;

interface Active {
  step: ReplayStep;
  t: number;
  dur: number;
  // place only
  pieceId?: string;
  from?: Transform;
  to?: Transform;
  // jigsaw only: live preview (mutated while drawing) and cumulative segment lengths
  preview?: CutPreview & { path: Point[] };
  lengths?: number[];
  // glue only
  glue?: [string, string];
  // wait only: belt seconds already run
  waited?: number;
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
  private readonly reducedMotion: boolean;

  private readonly steps: readonly ReplayStep[];
  private lingering = false;

  constructor(level: LevelDef, steps: readonly ReplayStep[], opts: ReplayOptions = {}) {
    this.steps = steps;
    this.engine = new GameEngine(level);
    this.engine.ghost = true;
    const rm = !!opts.reducedMotion;
    this.reducedMotion = rm;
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
    if (step.type === 'jigsaw') {
      if (step.path.length < 2) return false;
      e.setTool('jigsaw');
      const lengths = [0];
      for (let i = 1; i < step.path.length; i++) {
        const [a, b] = [step.path[i - 1], step.path[i]];
        lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
      const p0 = step.path[0];
      this.active = { step, t: 0, dur: this.cutDur * 1.6, lengths, preview: { a: p0, b: p0, locked: [], path: [p0] } };
      return true;
    }
    if (step.type === 'chisel') {
      e.setTool('chisel');
      this.active = { step, t: 0, dur: this.cutDur * 0.5 };
      return true;
    }
    if (step.type === 'turn' || step.type === 'lathe-cut') {
      if (!e.level.lathe) return false;
      e.setTool('saw');
      this.active = { step, t: 0, dur: step.type === 'turn' ? this.placeDur * 0.6 : this.cutDur };
      return true;
    }
    if (step.type === 'wait') {
      this.active = { step, t: 0, dur: this.reducedMotion ? 0.05 : step.seconds / WAIT_SPEED, waited: 0 };
      return true;
    }
    if (step.type === 'glue' || step.type === 'glue-at') {
      const ids: [string, string] | null =
        step.type === 'glue'
          ? [step.a, step.b]
          : ((a, b) => (a && b ? [a.id, b.id] : null))(hitTestPieces(e.pieces, step.a), hitTestPieces(e.pieces, step.b));
      if (!ids) return false;
      e.setTool('glue');
      this.active = { step, t: 0, dur: this.placeDur * 0.6, glue: ids };
      return true;
    }
    let pieceId: string;
    let to: Transform;
    if (step.type === 'move') {
      const piece = findPieceByPlankPoint(e.pieces, step.pick);
      if (!piece) return false;
      pieceId = piece.id;
      to = placeByAnchor(step.rotate ?? 0, step.anchor, step.to, step.flip);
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
    if (a.step.type === 'jigsaw') {
      this.drawPath(a, a.step.path, ease(k));
      return;
    }
    if (a.step.type === 'chisel') {
      this.pointer = a.step.at;
      e.ghostPointer = a.step.at;
      return;
    }
    if (a.step.type === 'lathe-cut') {
      const [p0, p1] = e.level.lathe!.saw[0];
      const k2 = ease(k);
      const at: Point = [p0[0] + (p1[0] - p0[0]) * k2, p0[1] + (p1[1] - p0[1]) * k2];
      this.pointer = at;
      e.ghostPointer = at;
      e.cutPreview = { a: p0, b: at, locked: [] };
      return;
    }
    if (a.step.type === 'wait') {
      const target = a.step.seconds * k;
      e.tick(target - a.waited!);
      a.waited = target;
      return;
    }
    if (a.step.type === 'glue' || a.step.type === 'glue-at' || a.step.type === 'turn') return;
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
    } else if (a.step.type === 'jigsaw') {
      e.tryJigsaw(a.step.path, a.step.extension);
    } else if (a.step.type === 'chisel') {
      e.tryChisel(a.step.at, a.step.radius);
    } else if (a.step.type === 'turn') {
      e.turnLathe();
    } else if (a.step.type === 'lathe-cut') {
      e.cutPreview = null;
      e.cutOnLathe();
    } else if (a.step.type === 'wait') {
      e.tick(a.step.seconds - (a.waited ?? 0));
    } else if (a.glue) {
      e.tryGlue(a.glue[0], a.glue[1]);
    } else {
      e.clearPreview(a.pieceId!);
      e.commitTransform(a.pieceId!, a.to!, 0, { snapRotation: false });
    }
  }

  /** Grow the jigsaw preview along `path` to fraction k of its length (mutates the preview in place). */
  private drawPath(a: Active, path: readonly Point[], k: number) {
    const lengths = a.lengths!;
    const preview = a.preview!;
    const s = k * lengths[lengths.length - 1];
    let i = 1;
    while (i < path.length - 1 && lengths[i] < s) i++;
    const [p, q] = [path[i - 1], path[i]];
    const f = Math.min(1, Math.max(0, (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)));
    const at: Point = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    preview.path.pop(); // previous tip
    for (let j = preview.path.length; j < i; j++) preview.path.push(path[j]);
    preview.path.push(at);
    preview.b = at;
    this.pointer = at;
    this.engine.ghostPointer = at;
    this.engine.cutPreview = preview;
  }

  /** Move the centroid in a straight line and rotate along the shortest angle (flip turns over halfway). */
  private interp(shape: Parameters<typeof centroid>[0], from: Transform, to: Transform, k: number): Transform {
    const c = centroid(shape);
    const c0 = applyTransform(from, c);
    const c1 = applyTransform(to, c);
    const rot = from.rot + angleDiff(to.rot, from.rot) * k;
    return placeByAnchor(rot, c, [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k], !!(k < 0.5 ? from.flip : to.flip));
  }
}
