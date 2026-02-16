/**
 * SketchConnect stage (Pass 1): place primary route skeleton between zones.
 * Uses A* on land cells (not water/cliffs) to connect zone pairs from spec.connections.
 * Pure: (gridState, spec, rng) → gridState.
 * @module sketchConnect
 */

import { getCell, getTerrain, setRouteSkeleton } from './grid.js';
import { astar } from './pathfind.js';
import { connectionKey, hardFailConnections, isRequiredConnection } from './connection-utils.js';

/** Terrain types that block route placement in sketch (water, cliffs). */
const BLOCKING_TERRAIN = new Set(['water', 'ocean', 'sea', 'cliffs']);

/**
 * Return a passable predicate for sketch: in bounds and not blocking terrain.
 * @param {{ width: number, height: number, terrain?: (string|null)[][] }} grid
 * @returns {(x: number, y: number) => boolean}
 */
function passableForSketch(grid) {
  const { width, height } = grid;
  return (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    const t = getTerrain(grid, x, y);
    return !(t && BLOCKING_TERRAIN.has(t));
  };
}

/**
 * Find a representative cell in zoneId (e.g. centroid of zone bbox).
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {string} zoneId
 * @param {(x: number, y: number) => boolean} passable
 * @returns {[number, number]|null}
 */
function zoneAnchor(grid, zoneId, passable) {
  let minX = grid.width, minY = grid.height, maxX = -1, maxY = -1;
  let count = 0;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (getCell(grid, x, y) === zoneId) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
  }
  if (count === 0) return null;
  const cx = Math.floor((minX + maxX) / 2);
  const cy = Math.floor((minY + maxY) / 2);
  if (passable(cx, cy)) return [cx, cy];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && nx < grid.width && ny >= 0 && ny < grid.height && getCell(grid, nx, ny) === zoneId && passable(nx, ny)) {
        return [nx, ny];
      }
    }
  }
  return null;
}

/**
 * SketchConnect: for each spec.connection, A* from zone "from" to zone "to", mark path as route skeleton.
 * @param {import('./grid.js').GridState} gridState
 * @param {{ connections?: Array<{ from: string, to: string }> }} spec
 * @param {() => number} _rng
 * @returns {typeof gridState}
 */
export function sketchConnect(gridState, spec, _rng) {
  if (!gridState) return gridState;
  const list = spec.connections;
  if (!Array.isArray(list) || list.length === 0) return gridState;

  const passable = passableForSketch(gridState);
  const { width, height } = gridState;
  const hardFail = hardFailConnections(spec);
  gridState.connectionDiagnostics = gridState.connectionDiagnostics ?? [];
  const requiredFailures = [];

  for (let i = 0; i < list.length; i++) {
    const conn = list[i];
    const fromId = conn.from;
    const toId = conn.to;
    const key = connectionKey(conn, i);
    const required = isRequiredConnection(conn);
    const start = zoneAnchor(gridState, fromId, passable);
    const end = zoneAnchor(gridState, toId, passable);
    if (!start || !end) {
      const reason = !start && !end
        ? 'missing passable anchors for both zones'
        : !start
          ? `missing passable anchor for zone "${fromId}"`
          : `missing passable anchor for zone "${toId}"`;
      const diag = { key, stage: 'sketch', from: fromId, to: toId, required, success: false, reason };
      gridState.connectionDiagnostics.push(diag);
      if (required) requiredFailures.push(diag);
      continue;
    }
    const path = astar(width, height, start[0], start[1], end[0], end[1], passable);
    if (!path) {
      const diag = { key, stage: 'sketch', from: fromId, to: toId, required, success: false, reason: 'no sketch path found' };
      gridState.connectionDiagnostics.push(diag);
      if (required) requiredFailures.push(diag);
      continue;
    }
    for (const [x, y] of path) {
      setRouteSkeleton(gridState, x, y);
    }
    gridState.connectionDiagnostics.push({ key, stage: 'sketch', from: fromId, to: toId, required, success: true });
  }

  if (hardFail && requiredFailures.length > 0) {
    const first = requiredFailures[0];
    throw new Error(
      `SketchConnect: required connection failed (${first.from} -> ${first.to}): ${first.reason}. ` +
      'Fix zone placement/terrain or mark the connection as optional with "required": false.'
    );
  }

  return gridState;
}
