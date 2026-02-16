/**
 * Resolve stage: validate spec, resolve size to dimensions.
 * For M0 we only resolve dimensions (use size.width/height as-is).
 * Pure: (gridState, spec, rng) → gridState; for M0 we create initial grid from spec.
 * @module resolve
 */

import { createGrid } from './grid.js';

/**
 * Resolve stage. Validates spec (caller should run validateSpec first),
 * creates initial empty grid with resolved dimensions.
 * @param {null} _gridState - Ignored for resolve (we create the grid).
 * @param {{ size: { width: number, height: number } }} spec - Validated spec.
 * @param {() => number} _rng - Unused in resolve.
 * @returns {{ width: number, height: number, cells: (string|null)[][] }}
 */
export function resolve(_gridState, spec, _rng) {
  const width = spec.size.width;
  const height = spec.size.height;
  return createGrid(width, height);
}
