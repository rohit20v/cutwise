import type { Point, Polygon } from '../geometry/types';
import type { ValidationOptions } from '../geometry/validation';

/** The workbench is a fixed portrait board in units. Levels are authored in these coordinates. */
export const BOARD = { width: 12, height: 18 } as const;

export type Material = 'oak' | 'walnut' | 'pine';

export type LevelCategory = 'basics' | 'geometry' | 'efficiency' | 'advanced';

export const CATEGORY_INFO: Record<LevelCategory, { title: string; blurb: string }> = {
  basics: { title: 'Basics', blurb: 'Straight cuts, diagonals, moving and turning.' },
  geometry: { title: 'Geometry', blurb: 'Triangles, symmetry, angles and decomposition.' },
  efficiency: { title: 'Efficiency', blurb: 'Fewest cuts. Every offcut counts.' },
  advanced: { title: 'Advanced', blurb: 'Irregular stock and less obvious strategies.' },
};

/**
 * Steps of the intended solution. Used by automated tests (and for visual hints), run
 * through exactly the same rules as gameplay.
 *
 * - `cut`: a saw stroke from `from` to `to` in world coordinates.
 * - `move`: picks the piece containing `pick` (a point in the ORIGINAL plank frame),
 *   sets its absolute rotation to `rotate` degrees and positions it so that `anchor`
 *   (also original-plank frame) lands on world point `to`.
 */
export type SolutionStep =
  | { type: 'cut'; from: Point; to: Point }
  | { type: 'move'; pick: Point; rotate?: number; anchor: Point; to: Point };

export interface LevelDef {
  id: string;
  name: string;
  category: LevelCategory;
  /** One-line goal shown at level start. */
  objective: string;
  /** Contextual hint text. */
  hint: string;
  plank: { shape: Polygon; material: Material };
  /** Target silhouette (one or more polygons). */
  target: Polygon[];
  /** Number of cuts in the intended (optimal) solution. */
  parCuts: number;
  solution: SolutionStep[];
  /** Optional contextual coaching for the first levels. */
  coach?: 'cut' | 'move' | 'rotate';
  validation?: ValidationOptions;
}
