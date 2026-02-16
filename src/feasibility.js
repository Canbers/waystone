/**
 * Feasibility stage (Pass 1): hard gate before detail. Throws if coarse connectivity fails.
 * Flood fill over land (zone + route skeleton); if any zone has no cell reachable from the first, throw.
 * @module feasibility
 */

import { getCell, getTerrain } from './grid.js';
import { floodFill } from './pathfind.js';

const BLOCKING_TERRAIN = new Set(['water', 'ocean', 'sea', 'cliffs']);

/**
 * Passable for feasibility: in bounds, not blocking terrain. (Zone + route skeleton cells are the graph.)
 * @param {{ width: number, height: number, terrain?: (string|null)[][], routeSkeleton?: boolean[][] }} grid
 */
function passableForFeasibility(grid) {
  const { width, height } = grid;
  return (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    const t = getTerrain(grid, x, y);
    if (t && BLOCKING_TERRAIN.has(t)) return false;
    return true;
  };
}

/**
 * Find first land cell (for flood fill start).
 * @param {{ width: number, height: number, terrain?: (string|null)[][] }} grid
 * @param {(x: number, y: number) => boolean} passable
 * @returns {[number, number]|null}
 */
function firstLandCell(grid, passable) {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (passable(x, y)) return [x, y];
    }
  }
  return null;
}

/**
 * Feasibility gate: ensure all zones have at least one cell reachable from a single flood fill.
 * Throws if the map is disconnected (e.g. zones split by water with no route).
 * @param {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][], routeSkeleton?: boolean[][] }} gridState
 * @param {{ zones: Array<{ id: string }> }} spec
 * @throws {Error} If coarse connectivity fails
 */
export function feasibility(gridState, spec) {
  if (!gridState) return gridState;
  const passable = passableForFeasibility(gridState);
  const start = firstLandCell(gridState, passable);
  if (!start) {
    throw new Error('Feasibility: no land cell found. Check terrain edges.');
  }
  const reached = floodFill(gridState.width, gridState.height, start[0], start[1], passable);
  const zoneIds = new Set((spec.zones || []).map((z) => z.id));
  for (const zoneId of zoneIds) {
    let found = false;
    for (let y = 0; y < gridState.height && !found; y++) {
      for (let x = 0; x < gridState.width; x++) {
        if (getCell(gridState, x, y) === zoneId && reached.has(`${x},${y}`)) {
          found = true;
          break;
        }
      }
    }
    if (!found) {
      throw new Error(
        `Feasibility: zone "${zoneId}" is not reachable from the rest of the map (disconnected). ` +
          'Add a connection or adjust terrain.'
      );
    }
  }
  return gridState;
}
