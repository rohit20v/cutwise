import type { AssemblyReport } from '../geometry/validation';
import type { Transform } from '../geometry/transforms';
import type { Point } from '../geometry/types';
import type { CutRejection, Piece } from './rules';
import type { LevelResult } from './scoring';

import type { ToolId } from './tools';
export type Tool = ToolId;

/** Undoable state. Immutable snapshots. */
export interface EngineSnapshot {
  pieces: Piece[];
  cuts: number;
  /** Action log and id counter travel with snapshots so undo/redo stay consistent. */
  log: readonly ReplayAction[];
  nextId: number;
  /** Conveyor: the belt time the pieces' transforms are valid for (the belt keeps its own time across undo). */
  beltAt: number;
}

/** One effective committed player action (for ghost replay). */
export type ReplayAction =
  | { type: 'cut'; a: Point; b: Point; extension?: number }
  | { type: 'place'; pieceId: string; transform: Transform }
  | { type: 'jigsaw'; path: Point[]; extension?: number }
  | { type: 'chisel'; at: Point; radius: number }
  | { type: 'glue'; a: string; b: string }
  | { type: 'turn' }
  | { type: 'lathe-cut' }
  /** Conveyor: the belt ran this long before the next action (recorded so replays line up). */
  | { type: 'wait'; seconds: number };

export interface EngineMessage {
  id: number;
  text: string;
  kind: 'info' | 'warn' | 'success';
}

/** What React needs. Changes only on discrete events (never during pointer moves). */
export interface EngineSummary {
  levelId: string;
  cuts: number;
  parCuts: number;
  pieceCount: number;
  selectedId: string | null;
  tool: Tool;
  canUndo: boolean;
  /** Undos left this attempt; null = unlimited. */
  undosLeft: number | null;
  canRedo: boolean;
  solved: boolean;
  result: LevelResult | null;
  /** 0 = no hint; n = hint text + first n-1 solution cut lines revealed. */
  hintStep: number;
  maxHintStep: number;
  message: EngineMessage | null;
  /** Pieces currently placed inside the target. */
  fittedCount: number;
  /** Share of the target area covered by fitted pieces, 0..1 (drives music intensity). */
  fitProgress: number;
  hasMoved: boolean;
}

export type EngineEvent =
  | {
      type: 'cut';
      chords: [Point, Point][];
      newPieceIds: string[];
      cuts: number;
      /** Every sawn chord lies on one of the level's solution lines. */
      perfect: boolean;
      /** Consecutive perfect cuts so far (0 after an imperfect cut). */
      combo: number;
      /** Warped wood: pieces that sprung, with their placement before springing. */
      sprung: { id: string; from: Transform }[];
    }
  /** Lathe: the mounted stock turned by `step` degrees. */
  | { type: 'turned'; step: number }
  | { type: 'cut-rejected'; reason: CutRejection }
  | { type: 'placed'; pieceId: string; snapped: boolean; fitted: boolean }
  | { type: 'rotated'; pieceId: string }
  /** Two pieces glued into `pieceId` (no cut). */
  | { type: 'glued'; pieceId: string }
  | { type: 'solved'; result: LevelResult; report: AssemblyReport }
  | { type: 'reset' }
  | { type: 'history' };
