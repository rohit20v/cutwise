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
import { bounds, pointInPolygon } from '../geometry/polygon';
import { applyTransform, mirrorAbout, rotateAbout, sameTransform, type Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { AssemblyReport } from '../geometry/validation';
import { simplifyPath } from '../geometry/polyline';
import type { LevelDef } from '../levels/levelTypes';
import type { EngineEvent, EngineMessage, EngineSnapshot, EngineSummary, ReplayAction, Tool } from './GameState';
import {
  advanceBelt,
  beltShift,
  chiselCut,
  clampToBoard,
  createInitialPieces,
  CUT_REJECTION_MESSAGES,
  CUT_RULES,
  gluePieces,
  jigsawCut,
  latheCut,
  latheTurn,
  placed,
  plankArea,
  sawCut,
  snapAngle,
  snapPlacement,
  worldCentroid,
  validateLevel,
  worldPolygon,
  type CutOutcome,
  type GlueOutcome,
  type Piece,
} from './rules';
import { solutionCutChords, solutionCuts } from './solutionRunner';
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

/** Levels whose cuts don't land where the authored stroke was drawn (hints are traced through the rules). */
const tracedHints = (l: LevelDef) => !!(l.lathe || l.mirror || l.conveyor || l.warp);

/** Per-attempt counters. `rotations` = committed hand turns, `undos` = undo presses that took something back (both feed Master Craftsman stamps), `onBeat` = cuts on the music's beat (counted by the game screen). */
const freshStats = () => ({ perfectCuts: 0, combo: 0, maxCombo: 0, hintsUsed: 0, rotations: 0, undos: 0, onBeat: 0, startedAt: Date.now() });

export class GameEngine {
  readonly level: LevelDef;
  private stack: Piece[];
  cuts = 0;
  selectedId: string | null = null;
  tool: Tool = 'saw';
  solved = false;
  result: LevelResult | null = null;
  hintStep = 0;
  /** Per-attempt stats (for rewards and achievements). */
  stats = freshStats();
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
  /** Assisted-cutting preference, set by the host: keeps a night board lit (the host also holds the belt). */
  assisted = false;
  /** Conveyor: seconds the belt has run (advanced only by `tick`; kept across undo, reset by restart). */
  beltTime = 0;
  /** Belt time the stored piece transforms are valid for; `pieces` catches them up on read. */
  private bakedAt = 0;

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
    this.stack = createInitialPieces(level);
    this.nextIdN = this.stack.length;
    this.targetPC = multiToPC(level.target);
    this.targetArea = Math.max(1e-9, regionsArea(unionAll(level.target)));
    this.plankArea = plankArea(level);
    this.summary = this.buildSummary();
  }

  /** All pieces, bottom to top, with belt pieces caught up to the current belt time. */
  get pieces(): Piece[] {
    if (this.bakedAt !== this.beltTime && this.level.conveyor) {
      this.stack = advanceBelt(this.stack, this.level.conveyor, this.beltTime - this.bakedAt);
      this.bakedAt = this.beltTime;
    }
    return this.stack;
  }

  set pieces(v: Piece[]) {
    this.stack = v;
  }

  /** Pieces as last caught up, without allocating (renderer): add `beltDelta` to a belt piece's x. */
  get rawPieces(): readonly Piece[] {
    return this.stack;
  }

  /** Conveyor: x distance a raw piece has travelled since it was last caught up (0 off the belt). */
  beltDelta(p: Piece): number {
    const c = this.level.conveyor;
    return c && p.belt ? beltShift(c, p.belt, this.beltTime - this.bakedAt) : 0;
  }

  /** Conveyor: run the belt for `dt` seconds (the host calls this only while playing). Rounded to 1e-9 s so Step lands exactly. */
  tick(dt: number) {
    if (!this.level.conveyor || this.solved || dt <= 0) return;
    this.beltTime = Math.round((this.beltTime + dt) * 1e9) / 1e9;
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
      undosLeft: this.undosLeft,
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
    return 1 + this.level.solution.filter((s) => s.type === 'cut' || s.type === 'lathe-cut').length;
  }

  private tracedHintCache: { type: 'cut' | 'lathe-cut'; chords: [Point, Point][] }[] | null = null;

  /** Mechanic levels: each solution saw / lathe cut and the chords it actually makes (plank frame), traced through the rules. */
  private get tracedHintSteps(): { type: 'cut' | 'lathe-cut'; chords: [Point, Point][] }[] {
    return (this.tracedHintCache ??= solutionCuts(this.level).filter(
      (c): c is { type: 'cut' | 'lathe-cut'; chords: [Point, Point][] } => c.type === 'cut' || c.type === 'lathe-cut',
    ));
  }

  private get tracedHintGroups(): [Point, Point][][] {
    return this.tracedHintSteps.map((c) => c.chords);
  }

  /**
   * Solution cut lines revealed by the hint system (plank frame). On mechanic levels (lathe, mirror,
   * conveyor, warp) they are the traced chords, so turned, sprung or moving boards show the right line.
   */
  get hintLines(): [Point, Point][] {
    if (this.hintStep < 2) return [];
    if (tracedHints(this.level)) return this.tracedHintGroups.slice(0, this.hintStep - 1).flat();
    return this.level.solution
      .filter((s): s is Extract<typeof s, { type: 'cut' }> => s.type === 'cut')
      .slice(0, this.hintStep - 1)
      .map((s) => [s.from, s.to]);
  }

  /**
   * Assisted cutting: saw along the most recently revealed hint line. On traced levels the step's chords
   * are mapped to the world through the pieces they cross (as they lie now) and sawn as one stroke along
   * the first chord's line, spanning every chord on it (a gang cut across lined-up belt boards stays one
   * stroke; mirror reflections follow by the rules).
   *
   * Lathe: when the revealed step is a lathe cut it is made with the lathe's Cut (mounted stock can't be
   * sawn freehand), but only if the stock is turned so the hint lies on the fixed saw line(s); otherwise
   * it is refused with 'lathe-align' ("turn the stock, then press Cut"). Returns the outcome (null when
   * no line is revealed or the hint no longer crosses any piece).
   */
  sawAlongHint(): CutOutcome | null {
    if (this.hintStep < 2) return null;
    if (!tracedHints(this.level)) {
      const lines = this.hintLines;
      const line = lines[lines.length - 1];
      return line ? this.tryCut(line[0], line[1]) : null;
    }
    const steps = this.tracedHintSteps;
    const step = steps[Math.min(this.hintStep - 1, steps.length) - 1];
    if (!step) return null;
    const world: [Point, Point][] = [];
    const crossed: Piece[] = [];
    for (const [a, b] of step.chords) {
      const piece = this.pieces.find((p) => pointInPolygon([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p.shape));
      if (!piece) continue;
      crossed.push(piece);
      world.push([applyTransform(piece.transform, a), applyTransform(piece.transform, b)]);
    }
    if (step.type === 'lathe-cut') return this.latheAlongHint(world, crossed);
    if (!world.length) return null;
    const [o, q] = world[0];
    const len = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    const ux = (q[0] - o[0]) / len;
    const uy = (q[1] - o[1]) / len;
    let lo = 0;
    let hi = len;
    for (const chord of world) {
      for (const [x, y] of chord) {
        if (Math.abs((x - o[0]) * uy - (y - o[1]) * ux) > 1e-6) continue;
        const t = (x - o[0]) * ux + (y - o[1]) * uy;
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
    }
    // Stretch past both ends so the stroke clearly crosses the wood.
    return this.tryCut([o[0] + ux * (lo - 0.3), o[1] + uy * (lo - 0.3)], [o[0] + ux * (hi + 0.3), o[1] + uy * (hi + 0.3)]);
  }

  /** Assisted cutting, lathe step: press Cut when every hint chord lies (now) on mounted stock along a saw line. */
  private latheAlongHint(world: [Point, Point][], crossed: Piece[]): CutOutcome {
    const lathe = this.level.lathe;
    const onSaw = (p: Point) =>
      !!lathe &&
      lathe.saw.some(([a, b]) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len < 0.03;
      });
    const lined = world.length > 0 && crossed.every((p) => p.mounted) && world.every(([a, b]) => onSaw(a) && onSaw(b));
    if (this.solved || !lined) {
      const res = { ok: false as const, reason: 'lathe-align' as const };
      if (!this.solved) this.reject(res.reason);
      return res;
    }
    return this.cutOnLathe();
  }

  say(text: string, kind: EngineMessage['kind'] = 'info') {
    this.message = { id: ++this.messageId, text, kind };
    this.emit();
  }

  // ------------------------------------------------------------------ history

  private snapshot(nextId = this.nextIdN): EngineSnapshot {
    return { pieces: this.pieces, cuts: this.cuts, log: this.log, nextId, beltAt: this.bakedAt };
  }

  /** Append an action to the log; on conveyor levels a wait first records how long the belt ran. */
  private record(action: ReplayAction) {
    let log = this.log;
    if (this.level.conveyor) {
      const logged = log.reduce((t, a) => (a.type === 'wait' ? t + a.seconds : t), 0);
      if (this.beltTime - logged > 1e-9) log = [...log, { type: 'wait', seconds: this.beltTime - logged }];
    }
    this.log = [...log, action];
  }

  private pushHistory(nextId?: number) {
    this.past.push(this.snapshot(nextId));
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
  }

  private restore(s: EngineSnapshot) {
    this.pieces = s.pieces;
    this.bakedAt = s.beltAt;
    this.cuts = s.cuts;
    this.log = s.log;
    this.nextIdN = s.nextId;
    this.preview.clear();
    if (this.selectedId && !this.pieces.some((p) => p.id === this.selectedId)) this.selectedId = null;
    this.refreshFitted();
  }

  /** Undos this attempt may use (null = unlimited). Bonus undos (`grantUndo`) add to it; Restart resets both. */
  private undoAllowance: number | null = null;
  private bonusUndos = 0;

  /** Undos left this attempt, or null when unlimited. */
  get undosLeft(): number | null {
    return this.undoAllowance === null ? null : Math.max(0, this.undoAllowance + this.bonusUndos - this.stats.undos);
  }

  /** Limit undos per attempt (null = unlimited). Set once when a game starts. */
  setUndoAllowance(n: number | null) {
    this.undoAllowance = n;
    this.emit({ type: 'history' });
  }

  /** One more undo for this attempt (after a rewarded ad or a chip payment). */
  grantUndo() {
    this.bonusUndos++;
    this.emit({ type: 'history' });
  }

  /**
   * Take the last action back. Undoing nothing is a no-op that costs nothing; a refusal is never logged or counted.
   * Returns 'limit' when the allowance is used up so the UI can offer more.
   */
  undo(): 'undone' | 'nothing' | 'limit' {
    if (this.solved || this.past.length === 0) return 'nothing';
    if (this.undosLeft === 0) return 'limit';
    const s = this.past.pop()!;
    this.stats.undos++;
    this.future.push(this.snapshot());
    this.restore(s);
    this.emit({ type: 'history' });
    return 'undone';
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
    this.beltTime = 0;
    this.bakedAt = 0;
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
    this.stats = freshStats();
    this.bonusUndos = 0;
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

  /**
   * Select (and bring to front). Selecting alone changes no placement: a conveyor piece keeps riding the
   * belt until it is actually put down (`commitTransform`) or glued, which are recorded and undoable.
   */
  select(id: string | null) {
    const pieces = this.pieces;
    if (id === this.selectedId && (id === null || pieces[pieces.length - 1]?.id === id)) return;
    this.selectedId = id;
    if (id) {
      const i = pieces.findIndex((p) => p.id === id);
      if (i >= 0) this.pieces = [...pieces.slice(0, i), ...pieces.slice(i + 1), pieces[i]];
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
    return this.applyCut((id) => sawCut(this.level, this.pieces, a, b, id, extension), { type: 'cut', a, b, extension });
  }

  /** Jigsaw: freeform cut along a world path (simplified to ≤ 24 points). One cut. */
  tryJigsaw(path: readonly Point[], extension?: number): CutOutcome {
    const simple = simplifyPath(path, CUT_RULES.maxPathPoints, 0);
    return this.applyCut((id) => jigsawCut(this.level, this.pieces, simple, id, extension), { type: 'jigsaw', path: simple, extension });
  }

  /** Chisel: notch the edge nearest world point `at` (within `radius` units). One cut. */
  tryChisel(at: Point, radius: number): CutOutcome {
    return this.applyCut((id) => chiselCut(this.level, this.pieces, at, radius, id), { type: 'chisel', at, radius });
  }

  /** Lathe: saw along the fixed line(s) through the mounted stock. */
  cutOnLathe(): CutOutcome {
    const lathe = this.level.lathe;
    if (!lathe) return { ok: false, reason: 'lathe-empty' };
    return this.applyCut((id) => latheCut(this.pieces, lathe, id), { type: 'lathe-cut' });
  }

  /** Lathe: turn the mounted stock one step clockwise. Undoable; no cut. */
  turnLathe(): boolean {
    const lathe = this.level.lathe;
    if (!lathe || this.solved) return false;
    const next = latheTurn(this.pieces, lathe);
    if (!next) {
      this.reject('lathe-empty');
      return false;
    }
    this.pushHistory();
    this.record({ type: 'turn' });
    this.pieces = next;
    this.message = null;
    this.emit({ type: 'turned', step: lathe.step });
    return true;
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
    this.record(action);
    this.pieces = res.pieces;
    this.cuts += res.cuts;
    if (this.selectedId && res.splitPieceIds.includes(this.selectedId)) this.selectedId = null;
    this.message = null;
    this.refreshFitted();
    const perfect = this.isPerfect(res.sourceChords);
    this.stats.combo = perfect ? this.stats.combo + 1 : 0;
    if (perfect) this.stats.perfectCuts++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
    this.emit({ type: 'cut', chords: res.chords, newPieceIds: res.newPieceIds, cuts: res.cuts, perfect, combo: this.stats.combo, sprung: res.sprung });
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
    this.record({ type: 'glue', a: aId, b: bId });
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

  /**
   * Commit a new transform for a piece, applying rotation and vertex snapping. Takes it off the lathe
   * and the belt. On warped levels the hand can't turn wood: the piece keeps its rotation.
   */
  commitTransform(id: string, t: Transform, snapRadius: number, opts: { snapRotation?: boolean } = {}) {
    this.preview.delete(id);
    const piece = this.getPiece(id);
    if (!piece || this.solved) return;
    let next = t;
    if (this.level.warp && !next.flip === !piece.transform.flip && next.rot !== piece.transform.rot) {
      next = rotateAbout(next, piece.transform.rot - next.rot, worldCentroid(piece, next));
      next = { ...next, rot: piece.transform.rot };
    }
    if (opts.snapRotation !== false && !this.level.warp) {
      const snappedRot = snapAngle(next.rot);
      if (snappedRot !== next.rot) {
        next = rotateAbout(next, snappedRot - next.rot, worldCentroid(piece, next));
        next = { ...next, rot: snappedRot };
      }
    }
    const snap = snapPlacement(piece, next, this.pieces, this.level.target, snapRadius);
    next = clampToBoard(piece, snap.transform);
    if (sameTransform(next, piece.transform)) {
      this.emit();
      return;
    }
    if (!next.flip === !piece.transform.flip && next.rot !== piece.transform.rot) this.stats.rotations++;
    this.pushHistory();
    this.record({ type: 'place', pieceId: id, transform: next });
    this.pieces = this.pieces.map((p) => (p.id === id ? placed(p, next) : p));
    this.hasMoved = true;
    this.refreshFitted();
    this.emit({ type: 'placed', pieceId: id, snapped: snap.snapped, fitted: this.fitted.has(id) });
    this.checkSolved();
  }

  /** Rotate a piece about its centroid by `deg` (e.g. toolbar buttons), then snap. */
  rotatePiece(id: string, deg: number, snapRadius: number) {
    const piece = this.getPiece(id);
    if (!piece) return;
    if (this.level.warp) {
      this.say('Warped boards only turn when they spring', 'warn');
      return;
    }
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
