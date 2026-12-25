/**
 * Core geometry types. Pure data — no DOM, no PixiJS.
 *
 * Coordinates are in "board units" (1 unit = one grid cell on the workbench).
 * The y axis points down (screen convention), so a positive rotation is clockwise
 * on screen.
 */

export type Point = readonly [number, number];

/** A simple polygon ring. Not closed (first point is not repeated). Any orientation. */
export type Polygon = Point[];

/** A set of disjoint simple polygons (no holes in this game). */
export type MultiPolygon = Polygon[];

/** Absolute epsilon used for coordinate comparisons. */
export const EPS = 1e-9;

/** Coordinates are rounded to this grid after transforms to suppress float noise. */
export const COORD_PRECISION = 1e-9;
