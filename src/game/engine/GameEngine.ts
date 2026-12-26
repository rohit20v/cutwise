/**
 * Interactive game engine. Owns the authoritative game state for one level: pieces, cuts,
 * selection, tool, history and validation. Rendering-agnostic and DOM-free.
 *
 * - React subscribes to a summary that only changes on discrete events.
 * - The renderer polls `version` / `pieces` / `preview` every frame (cheap, no React work).
 * - Transient drag transforms live in `preview` and only enter history on commit.
 */
import { area } from '../geometry/area';
import { intersect, multiToPC, regionsArea, unionAll } from '../geometry/boolean';
import { bounds } from '../geometry/polygon';
import { mirrorAbout, rotateAbout, sameTransform, type Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { AssemblyReport } from '../geometry/validation';
import { simplifyPath } from '../geometry/polyline';
import { BOARD, type LevelDef } from '../levels/levelTypes';
import type { EngineEvent, EngineMessage, EngineSnapshot, EngineSummary, ReplayAction, Tool } from './GameState';
import {
  chiselPieces,
  createInitialPieces,
  CUT_REJECTION_MESSAGES,
  CUT_RULES,
  cutPieces,
  gluePieces,
  jigsawPieces,
  plankArea,
  snapAngle,
  snapPlacement,
  worldCentroid,
  validateLevel,
  worldPolygon,
  type CutOutcome,
  type GlueOutcome,
  type Piece,
} from './rules';
import { solutionCutChords } from './solutionRunner';
import { scoreLevel, type LevelResult } from './scoring';

const HISTORY_LIMIT = 100;

export interface CutPreview {
  a: Point;
  b: Point;
  locked: Point[];
  /** Jigsaw only: the path drawn so far (world). `a`/`b` are its first and latest points. */
  path?: Point[];
}

/** Tool guidance shown when a workshop tool is picked up. */
const TOOL_TIPS: Partial<Record<Tool, string>> = {
  jigsaw: 'Draw a path all the way across a piece',
  chisel: 'Tap a piece’s edge to chisel out a notch',
  glue: 'Tap two pieces whose edges touch to glue them',
};

export class GameEngine {
  readonly level: LevelDef;
  pieces: Piece[];
  cuts = 0;
  selectedId: string | null = null;
  tool: Tool = 'saw';
  solved = false;
  result: LevelResult | null = null;
  hintStep = 0;
  /** Per-attempt stats (for rewards and achievements). */
  stats = { perfectCuts: 0, combo: 0, maxCombo: 0, hintsUsed: 0, startedAt: Date.now() };
  fitProgress = 0;
  private solutionLines: [Point, Point][] | null = null;
  fitted = new Set<string>();
  /** Transient transforms while dragging. */
  readonly preview = new Map<string, Transform>();
  /** Live saw stroke (renderer only). */
  cutPreview: CutPreview | null = null;
  /** Bumped on every piece/state change so the renderer can resync cheaply. */
  version = 0;
  hasMoved = false;
  /** True for replay engines: renderer shows the "ghost" look and uses `ghostPointer` for the saw blade. */
  ghost = false;
  ghostPointer: Point | null = null;

  private log: readonly ReplayAction[] = [];
  private past: EngineSnapshot[] = [];
  private future: EngineSnapshot[] = [];
  private nextIdN: number;
  private message: EngineMessage | null = null;
  private messageId = 0;
  private summary: EngineSummary;
  private listeners = new Set<() => void>();
  private eventListeners = new Set<(e: EngineEvent) => void>();
  private readonly targetPC;
  readonly plankArea: number;
  private readonly targetArea: number;

  constructor(level: LevelDef) {
    this.level = level;
    this.pieces = createInitialPieces(level);
    this.nextIdN = this.pieces.length;
    this.targetPC = multiToPC(level.target);
    this.targetArea = Math.max(1e-9, regionsArea(unionAll(level.target)));
    this.plankArea = plankArea(level);
    this.summary = this.buildSummary();
  }

  // ------------------------------------------------------------------ subscriptions

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSummary = (): EngineSummary => this.summary;

  onEvent(fn: (e: EngineEvent) => void): () => void {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  private emit(event?: EngineEvent) {
    this.version++;
    this.summary = this.buildSummary();
    if (event) for (const l of this.eventListeners) l(event);
    for (const l of this.listeners) l();
  }

  private buildSummary(): EngineSummary {
    return {
      levelId: this.level.id,
      cuts: this.cuts,
      parCuts: this.level.parCuts,
      pieceCount: this.pieces.length,
      selectedId: this.selectedId,
      tool: this.tool,
      canUndo: this.past.length > 0 && !this.solved,
      canRedo: this.future.length > 0 && !this.solved,
      solved: this.solved,
      result: this.result,
      hintStep: this.hintStep,
      maxHintStep: this.maxHintStep,
      message: this.message,
      fittedCount: this.fitted.size,
      fitProgress: this.fitProgress,
      hasMoved: this.hasMoved,
    };
  }

  /** Effective committed actions, consistent with undo/redo. */
  get actionLog(): readonly ReplayAction[] {
    return this.log;
  }

  get maxHintStep(): number {
    return 1 + this.level.solution.filter((s) => s.type === 'cut').length;
  }

  /** Solution cut lines revealed by the hint system (plank frame). */
  get hintLines(): [Point, Point][] {
    if (this.hintStep < 2) return [];
    return this.level.solution
      .filter((s): s is Extract<typeof s, { type: 'cut' }> => s.type === 'cut')
      .slice(0, this.hintStep - 1)
      .map((s) => [s.from, s.to]);
  }

  say(text: string, kind: EngineMessage['kind'] = 'info') {
    this.message = { id: ++this.messageId, text, kind };
    this.emit();
  }

  // ------------------------------------------------------------------ history

  private snapshot(nextId = this.nextIdN): EngineSnapshot {
    return { pieces: this.pieces, cuts: this.cuts, log: this.log, nextId };
  }

  private pushHistory(nextId?: number) {
    this.past.push(this.snapshot(nextId));
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
  }

  private restore(s: EngineSnapshot) {
    this.pieces = s.pieces;
    this.cuts = s.cuts;
    this.log = s.log;
    this.nextIdN = s.nextId;
    this.preview.clear();
    if (this.selectedId && !this.pieces.some((p) => p.id === this.selectedId)) this.selectedId = null;
    this.refreshFitted();
  }

  undo() {
    if (this.solved) return;
    const s = this.past.pop();
    if (!s) return;
    this.future.push(this.snapshot());
    this.restore(s);
    this.emit({ type: 'history' });
  }

  redo() {
    if (this.solved) return;
    const s = this.future.pop();
    if (!s) return;
    this.past.push(this.snapshot());
    this.restore(s);
    this.emit({ type: 'history' });
  }

  restart() {
    this.pieces = createInitialPieces(this.level);
    this.cuts = 0;
    this.log = [];
    this.nextIdN = this.pieces.length;
    this.past = [];
    this.future = [];
    this.preview.clear();
    this.selectedId = null;
    this.solved = false;
    this.result = null;
    this.cutPreview = null;
    this.tool = 'saw';
    this.fitted.clear();
    this.fitProgress = 0;
    this.stats = { perfectCuts: 0, combo: 0, maxCombo: 0, hintsUsed: 0, startedAt: Date.now() };
    this.hasMoved = false;
    this.message = null;
    this.emit({ type: 'reset' });
  }

  // ------------------------------------------------------------------ tool & selection

  setTool(tool: Tool) {
    if (this.tool === tool) return;
    this.tool = tool;
    this.cutPreview = null;
    if (tool !== 'move') this.selectedId = null;
    const tip = TOOL_TIPS[tool];
    if (tip && !this.ghost) this.message = { id: ++this.messageId, text: tip, kind: 'info' };
    this.emit();
  }

  select(id: string | null) {
    if (id === this.selectedId && (id === null || this.pieces[this.pieces.length - 1]?.id === id)) return;
    this.selectedId = id;
    if (id) {
      // Bring to front.
      const i = this.pieces.findIndex((p) => p.id === id);
      if (i >= 0 && i !== this.pieces.length - 1) {
        const p = this.pieces[i];
        this.pieces = [...this.pieces.slice(0, i), ...this.pieces.slice(i + 1), p];
      }
    }
    this.emit();
  }

  // ------------------------------------------------------------------ keyboard / assistive helpers

  /** Piece ids in reading order (top to bottom, then left to right) for keyboard selection. */
  orderedPieceIds(): string[] {
    const row = (p: Piece) => Math.round(worldCentroid(p)[1] * 2);
    return [...this.pieces]
      .sort((a, b) => row(a) - row(b) || worldCentroid(a)[0] - worldCentroid(b)[0] || a.id.localeCompare(b.id))
      .map((p) => p.id);
  }

  /** Select the next/previous piece (wraps) and switch to the Move tool. Returns the new selection. */
  cycleSelection(dir: 1 | -1): string | null {
    if (this.solved || this.pieces.length === 0) return null;
    const ids = this.orderedPieceIds();
    const i = this.selectedId ? ids.indexOf(this.selectedId) : -1;
    const next = ids[i < 0 ? (dir > 0 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length];
    if (this.tool !== 'move') this.setTool('move');
    this.select(next);
    return next;
  }

  /** Move a piece by (dx, dy) board units (keyboard nudge); snapping uses `snapRadius`. */
  nudgePiece(id: string, dx: number, dy: number, snapRadius: number) {
    const piece = this.getPiece(id);
    if (!piece) return;
    const t = piece.transform;
    this.commitTransform(id, { ...t, tx: t.tx + dx, ty: t.ty + dy }, snapRadius);
  }

  /** Short spoken description of a piece, e.g. "Piece 2 of 3, fitted". */
  describePiece(id: string): string {
    const ids = this.orderedPieceIds();
    const n = ids.indexOf(id) + 1;
    if (n === 0) return '';
    const b = bounds(worldPolygon(this.getPiece(id)!));
    const r = (v: number) => (Math.round(v * 10) / 10).toString();
    return `Piece ${n} of ${ids.length}, ${r(b.maxX - b.minX)} by ${r(b.maxY - b.minY)} units, ${this.fitted.has(id) ? 'fitted on the outline' : 'not on the outline'}`;
  }

  getPiece(id: string): Piece | undefined {
    return this.pieces.find((p) => p.id === id);
  }

  displayTransform(p: Piece): Transform {
    return this.preview.get(p.id) ?? p.transform;
  }

  // ------------------------------------------------------------------ cutting

  setCutPreview(preview: CutPreview | null) {
    this.cutPreview = preview;
  }

  tryCut(a: Point, b: Point, extension?: number): CutOutcome {
    return this.applyCut((id) => cutPieces(this.pieces, a, b, id, { extension }), { type: 'cut', a, b, extension });
  }

  /** Jigsaw: freeform cut along a world path (simplified to ≤ 24 points). One cut. */
  tryJigsaw(path: readonly Point[], extension?: number): CutOutcome {
    const simple = simplifyPath(path, CUT_RULES.maxPathPoints, 0);
    return this.applyCut((id) => jigsawPieces(this.pieces, simple, id, { extension }), { type: 'jigsaw', path: simple, extension });
  }

  /** Chisel: notch the edge nearest world point `at` (within `radius` units). One cut. */
  tryChisel(at: Point, radius: number): CutOutcome {
    return this.applyCut((id) => chiselPieces(this.pieces, at, radius, id), { type: 'chisel', at, radius });
  }

  private reject(reason: Extract<CutOutcome, { ok: false }>['reason']) {
    this.message = { id: ++this.messageId, text: CUT_REJECTION_MESSAGES[reason], kind: 'warn' };
    this.emit({ type: 'cut-rejected', reason });
  }

  private applyCut(run: (nextId: () => string) => CutOutcome, action: ReplayAction): CutOutcome {
    this.cutPreview = null;
    if (this.solved) return { ok: false, reason: 'missed' };
    const idBefore = this.nextIdN;
    const res = run(() => `p${this.nextIdN++}`);
    if (!res.ok) {
      this.nextIdN = idBefore;
      this.reject(res.reason);
      return res;
    }
    this.pushHistory(idBefore);
    this.log = [...this.log, action];
    this.pieces = res.pieces;
    this.cuts += res.cuts;
    if (this.selectedId && res.splitPieceIds.includes(this.selectedId)) this.selectedId = null;
    this.message = null;
    this.refreshFitted();
    const perfect = this.isPerfect(res.sourceChords);
    this.stats.combo = perfect ? this.stats.combo + 1 : 0;
    if (perfect) this.stats.perfectCuts++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
    this.emit({ type: 'cut', chords: res.chords, newPieceIds: res.newPieceIds, cuts: res.cuts, perfect, combo: this.stats.combo });
    this.checkSolved();
    return res;
  }

  /** Glue piece `bId` onto piece `aId` (edges must touch). The merged piece keeps A's placement. No cut. */
  tryGlue(aId: string, bId: string): GlueOutcome {
    if (this.solved) return { ok: false, reason: 'missed' };
    const idBefore = this.nextIdN;
    const res = gluePieces(this.pieces, aId, bId, () => `p${this.nextIdN++}`);
    if (!res.ok) {
      this.nextIdN = idBefore;
      this.reject(res.reason);
      return res;
    }
    this.pushHistory(idBefore);
    this.log = [...this.log, { type: 'glue', a: aId, b: bId }];
    this.pieces = res.pieces;
    this.selectedId = null;
    this.message = null;
    this.refreshFitted();
    this.emit({ type: 'glued', pieceId: res.mergedId });
    this.checkSolved();
    return res;
  }

  // ------------------------------------------------------------------ moving & rotating

  setPreview(id: string, t: Transform) {
    this.preview.set(id, t);
  }

  clearPreview(id: string) {
    this.preview.delete(id);
  }

  /** Commit a new transform for a piece, applying rotation and vertex snapping. */
  commitTransform(id: string, t: Transform, snapRadius: number, opts: { snapRotation?: boolean } = {}) {
    this.preview.delete(id);
    const piece = this.getPiece(id);
    if (!piece || this.solved) return;
    let next = t;
    if (opts.snapRotation !== false) {
      const snappedRot = snapAngle(next.rot);
      if (snappedRot !== next.rot) {
        next = rotateAbout(next, snappedRot - next.rot, worldCentroid(piece, next));
        next = { ...next, rot: snappedRot };
      }
    }
    const snap = snapPlacement(piece, next, this.pieces, this.level.target, snapRadius);
    next = this.clampToBoard(piece, snap.transform);
    if (sameTransform(next, piece.transform)) {
      this.emit();
      return;
    }
    this.pushHistory();
    this.log = [...this.log, { type: 'place', pieceId: id, transform: next }];
    this.pieces = this.pieces.map((p) => (p.id === id ? { ...p, transform: next } : p));
    this.hasMoved = true;
    this.refreshFitted();
    this.emit({ type: 'placed', pieceId: id, snapped: snap.snapped, fitted: this.fitted.has(id) });
    this.checkSolved();
  }

  /** Rotate a piece about its centroid by `deg` (e.g. toolbar buttons), then snap. */
  rotatePiece(id: string, deg: number, snapRadius: number) {
    const piece = this.getPiece(id);
    if (!piece) return;
    const before = piece.transform;
    const t = rotateAbout(piece.transform, deg, worldCentroid(piece));
    this.commitTransform(id, t, snapRadius);
    const after = this.getPiece(id)?.transform;
    if (after && after.rot !== before.rot && !this.solved) this.emit({ type: 'rotated', pieceId: id });
  }

  /** Turn a piece over (left↔right, about its centroid). Two-sided levels only; undoable, logged as a placement. */
  flipPiece(id: string, snapRadius = 0) {
    const piece = this.getPiece(id);
    if (!piece || this.solved) return;
    if (!this.level.flippable) {
      this.say('These boards are finished on one side only', 'warn');
      return;
    }
    this.commitTransform(id, mirrorAbout(piece.transform, worldCentroid(piece)[0]), snapRadius);
  }

  private clampToBoard(piece: Piece, t: Transform): Transform {
    const c = worldCentroid(piece, t);
    const m = 0.4;
    const cx = Math.min(BOARD.width - m, Math.max(m, c[0]));
    const cy = Math.min(BOARD.height - m, Math.max(m, c[1]));
    if (cx === c[0] && cy === c[1]) return t;
    return { ...t, tx: t.tx + (cx - c[0]), ty: t.ty + (cy - c[1]) };
  }

  // ------------------------------------------------------------------ validation

  /** A cut is perfect when every sawn chord lies on a line of the level's intended solution. */
  private isPerfect(chords: [Point, Point][]): boolean {
    this.solutionLines ??= solutionCutChords(this.level).flat();
    if (!chords.length || !this.solutionLines.length) return false;
    const onLine = (p: Point, [a, b]: [Point, Point]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len < 0.03;
    };
    return chords.every((c) => this.solutionLines!.some((s) => onLine(c[0], s) && onLine(c[1], s)));
  }

  private refreshFitted() {
    const next = new Set<string>();
    let fittedArea = 0;
    for (const p of this.pieces) {
      const w = worldPolygon(p);
      const a = area(w);
      try {
        const inside = regionsArea(intersect(multiToPC([w]), this.targetPC));
        if (inside >= a * 0.985) {
          next.add(p.id);
          fittedArea += a;
        }
      } catch {
        /* treat as not fitted */
      }
    }
    this.fitted = next;
    this.fitProgress = Math.min(1, fittedArea / this.targetArea);
  }

  validate(): AssemblyReport {
    return validateLevel(this.level, this.pieces);
  }

  private checkSolved() {
    if (this.solved) return;
    const report = this.validate();
    if (!report.solved) return;
    const result = scoreLevel(report, this.cuts, this.level.parCuts, this.plankArea);
    if (!result) return;
    this.solved = true;
    this.result = result;
    this.selectedId = null;
    this.tool = 'move';
    this.message = null;
    this.emit({ type: 'solved', result, report });
  }

  /** Explicit check with human-readable feedback. */
  check(): AssemblyReport {
    const report = this.validate();
    if (report.solved) {
      this.checkSolved();
      return report;
    }
    const pct = (v: number) => Math.max(1, Math.round((v / report.targetArea) * 100));
    let text: string;
    if (report.issues.includes('empty')) text = 'Nothing is on the outline yet';
    else if (report.issues.includes('overlap')) text = 'Some pieces overlap';
    else if (report.issues.includes('extra')) text = `Wood sticks out past the outline (${pct(report.extraArea)}%)`;
    else if (report.issues.includes('missing')) text = `${pct(report.missingArea)}% of the outline is still empty`;
    else if (report.issues.includes('grain')) text = 'Grain runs the wrong way';
    else if (report.issues.includes('knot')) text = 'A knot is showing in the finished piece';
    else text = 'Not quite, check the alignment';
    this.message = { id: ++this.messageId, text, kind: 'warn' };
    this.emit();
    return report;
  }

  // ------------------------------------------------------------------ hints

  nextHint() {
    if (this.hintStep < this.maxHintStep) this.hintStep++;
    this.stats.hintsUsed = Math.max(this.stats.hintsUsed, this.hintStep);
    this.emit();
  }
}
