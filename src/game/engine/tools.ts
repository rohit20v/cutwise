/**
 * Tools the player can hold. CONTRACT: the mechanics agent adds behaviour for the new tools;
 * the game screen renders the tool switch from `availableTools`.
 */
import type { LevelDef } from '../levels/levelTypes';

export type ToolId = 'saw' | 'move' | 'jigsaw' | 'chisel' | 'glue';
/** Icon names (defined in app/components/Icon.tsx). */
export type ToolIcon = 'saw' | 'hand' | 'jigsaw' | 'chisel' | 'glue';

export const TOOL_INFO: Record<ToolId, { label: string; icon: ToolIcon; /** Workshop rank that unlocks it. */ rank: number }> = {
  saw: { label: 'Saw', icon: 'saw', rank: 1 },
  move: { label: 'Move', icon: 'hand', rank: 1 },
  jigsaw: { label: 'Jigsaw', icon: 'jigsaw', rank: 3 },
  chisel: { label: 'Chisel', icon: 'chisel', rank: 5 },
  glue: { label: 'Glue', icon: 'glue', rank: 7 },
};

/** Tools shown for a level. Base tools always; others when the level allows them. */
export function availableTools(_level: LevelDef): ToolId[] {
  return ['saw', 'move'];
}
