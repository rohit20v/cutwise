import { TOOL_INFO, type ToolIcon, type ToolId } from '../../game/engine/tools';

export type CoachTool = 'jigsaw' | 'chisel' | 'glue';

export interface CoachMark {
  icon: ToolIcon | 'swipe';
  text: string;
  /** The tool button to highlight while the player still has to pick the tool. */
  pointAt?: ToolId;
}

/**
 * Coaching for a tool the level introduces: first "pick it", then "use it". Gone for good once the
 * player has used the tool (the caller passes `used` from the persisted meta).
 */
export function toolCoach(tool: CoachTool, current: ToolId, used: boolean, hasSelection: boolean): CoachMark | null {
  if (used) return null;
  const { label, icon } = TOOL_INFO[tool];
  if (current !== tool) return { icon, text: `New tool: ${label}. Tap it below`, pointAt: tool };
  if (tool === 'jigsaw') return { icon: 'swipe', text: 'Drag a path across the piece, edge to edge' };
  if (tool === 'chisel') return { icon, text: 'Tap right on an edge to notch it' };
  return { icon, text: hasSelection ? 'Now tap the piece touching it' : 'Tap a piece, then one touching it' };
}
