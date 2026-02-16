/**
 * Connect stage (Pass 2): refine route skeleton into final road/path tiles.
 * Re-paths each connection with A* (walkable = not building/water) and sets tile to connection type.
 * Pure: (gridState, spec, rng) → gridState.
 * @module connect
 */

import { getTile, getTerrain, setTile, ensureTilesLayer, isWalkableTileType } from './grid.js';
import { astar } from './pathfind.js';
import { connectionKey, connectionType, hardFailConnections, isRequiredConnection } from './connection-utils.js';

/**
 * Passable for detail connect: in bounds, walkable (not building, not blocking terrain).
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][] }} grid
 */
function passableForConnect(grid) {
  const { width, height } = grid;
  return (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    const tile = getTile(grid, x, y);
    if (tile !== null && tile !== undefined) return isWalkableTileType(tile);
    const t = getTerrain(grid, x, y);
    return !t || isWalkableTileType(t);
  };
}

/**
 * Zone anchor: a passable cell in the zone (prefer centroid, else first passable in zone).
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {string} zoneId
 * @param {(x: number, y: number) => boolean} passable
 * @returns {[number, number]|null}
 */
function zoneAnchor(grid, zoneId, passable) {
  const candidates = [];
  let minX = grid.width, minY = grid.height, maxX = -1, maxY = -1;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.cells[y][x] !== zoneId) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      if (passable(x, y)) candidates.push([x, y]);
    }
  }
  if (candidates.length === 0) return null;
  const cx = Math.floor((minX + maxX) / 2);
  const cy = Math.floor((minY + maxY) / 2);
  let best = candidates[0];
  let bestDist = Infinity;
  for (const [x, y] of candidates) {
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = [x, y];
    }
  }
  return best;
}

/**
 * Connect: for each spec.connection, A* from zone to zone, set path cells to connection type (e.g. road, path).
 * @param {import('./grid.js').GridState} gridState
 * @param {{ connections?: Array<{ from: string, to: string, type?: string }> }} spec
 * @param {() => number} _rng
 * @returns {typeof gridState}
 */
export function connect(gridState, spec, _rng) {
  if (!gridState) return gridState;
  ensureTilesLayer(gridState);
  const list = spec.connections;
  if (!Array.isArray(list) || list.length === 0) return gridState;

  const passable = passableForConnect(gridState);
  const { width, height } = gridState;
  const hardFail = hardFailConnections(spec);
  gridState.connectionDiagnostics = gridState.connectionDiagnostics ?? [];
  gridState.realizedConnections = [];
  const requiredFailures = [];

  for (let i = 0; i < list.length; i++) {
    const conn = list[i];
    const type = connectionType(conn);
    const key = connectionKey(conn, i);
    const required = isRequiredConnection(conn);
    const start = zoneAnchor(gridState, conn.from, passable);
    const end = zoneAnchor(gridState, conn.to, passable);
    if (!start || !end) {
      const reason = !start && !end
        ? 'missing passable anchors for both zones'
        : !start
          ? `missing passable anchor for zone "${conn.from}"`
          : `missing passable anchor for zone "${conn.to}"`;
      const diag = { key, stage: 'detail', from: conn.from, to: conn.to, required, success: false, reason };
      gridState.connectionDiagnostics.push(diag);
      if (required) requiredFailures.push(diag);
      continue;
    }
    const path = astar(width, height, start[0], start[1], end[0], end[1], passable);
    if (!path) {
      const diag = { key, stage: 'detail', from: conn.from, to: conn.to, required, success: false, reason: 'no detail path found' };
      gridState.connectionDiagnostics.push(diag);
      if (required) requiredFailures.push(diag);
      continue;
    }
    for (const [x, y] of path) {
      setTile(gridState, x, y, type);
    }
    gridState.realizedConnections.push(key);
    gridState.connectionDiagnostics.push({ key, stage: 'detail', from: conn.from, to: conn.to, required, success: true });
  }

  if (hardFail && requiredFailures.length > 0) {
    const first = requiredFailures[0];
    throw new Error(
      `Connect: required connection failed (${first.from} -> ${first.to}): ${first.reason}. ` +
      'Fix geometry/terrain or mark the connection as optional with "required": false.'
    );
  }

  return gridState;
}
