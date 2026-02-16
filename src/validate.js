/**
 * Validate stage (Pass 2): hard constraint check (connectivity) and soft constraint log.
 * Throws if any walkable tile is unreachable. Always appends constraintsSatisfied to output.
 * @module validate
 */

import { getTile, getTerrain, isWalkableTileType } from './grid.js';
import { floodFill } from './pathfind.js';
import { connectionKey, hardFailConnections, isRequiredConnection } from './connection-utils.js';

/**
 * Passable = walkable for connectivity (can traverse).
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][] }} grid
 */
function walkable(grid) {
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
 * Find first walkable cell; prefer a road/path cell so flood starts on the connection network.
 * @param {{ width: number, height: number, tiles?: (string|null)[][] }} grid
 * @param {(x: number, y: number) => boolean} passable
 * @returns {[number, number]|null}
 */
function firstWalkable(grid, passable) {
  let fallback = null;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (!passable(x, y)) continue;
      const t = getTile(grid, x, y);
      if (t === 'road' || t === 'path' || t === 'alley' || (t && t.includes('road'))) return [x, y];
      if (fallback === null) fallback = [x, y];
    }
  }
  return fallback;
}

/**
 * Count total walkable cells.
 * @param {{ width: number, height: number }} grid
 * @param {(x: number, y: number) => boolean} passable
 * @returns {number}
 */
function countWalkable(grid, passable) {
  let n = 0;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (passable(x, y)) n++;
    }
  }
  return n;
}

/**
 * Build soft constraint log (zone position satisfaction). Grid has partition applied so we can check quadrant.
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {{ zones?: Array<{ id: string, position?: string }> }} spec
 * @returns {Array<{ type: string, subject: string, constraint: string, satisfied: boolean, score?: number, note?: string }>}
 */
function buildConstraintLog(grid, spec) {
  const log = [];
  const zones = spec.zones || [];
  const positionValues = new Set(['north', 'south', 'east', 'west', 'center']);
  const wThird = grid.width / 3;
  const hThird = grid.height / 3;
  const getQuadrant = (x, y) => {
    const inLeft = x < wThird;
    const inRight = x >= grid.width - wThird;
    const inTop = y < hThird;
    const inBottom = y >= grid.height - hThird;
    if (inTop && !inLeft && !inRight) return 'north';
    if (inBottom && !inLeft && !inRight) return 'south';
    if (inLeft) return 'west';
    if (inRight) return 'east';
    return 'center';
  };
  for (const zone of zones) {
    const position = zone.position || 'center';
    if (!positionValues.has(position)) continue;
    let inCorrectQuadrant = 0;
    let total = 0;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (grid.cells[y][x] === zone.id) {
          total++;
          if (getQuadrant(x, y) === position) inCorrectQuadrant++;
        }
      }
    }
    const score = total > 0 ? inCorrectQuadrant / total : 1;
    log.push({
      type: 'zone-position',
      subject: zone.id,
      constraint: `position: ${position}`,
      satisfied: score >= 0.5,
      score,
      note: score >= 1 ? undefined : `About ${Math.round(score * 100)}% of zone in ${position} quadrant.`,
    });
  }
  return log;
}

/**
 * Build connection realization entries for the soft-constraint log.
 * @param {{ realizedConnections?: string[], connectionDiagnostics?: Array<{ key: string, stage: string, reason?: string }> }} grid
 * @param {{ connections?: Array<{ from: string, to: string, type?: string, required?: boolean }> }} spec
 * @returns {Array<{ type: string, subject: string, constraint: string, satisfied: boolean, score?: number, note?: string }>}
 */
function buildConnectionLog(grid, spec) {
  const out = [];
  const list = spec.connections || [];
  const realized = new Set(grid.realizedConnections || []);
  const diagnostics = new Map();
  for (const d of grid.connectionDiagnostics || []) {
    if (!d || !d.key || d.stage !== 'detail' || !d.reason) continue;
    if (!diagnostics.has(d.key)) diagnostics.set(d.key, d.reason);
  }
  for (let i = 0; i < list.length; i++) {
    const conn = list[i];
    const key = connectionKey(conn, i);
    const required = isRequiredConnection(conn);
    const satisfied = realized.has(key);
    out.push({
      type: 'connection-realization',
      subject: `${conn.from}->${conn.to}`,
      constraint: required ? 'required connection realized' : 'optional connection realized',
      satisfied,
      score: satisfied ? 1 : 0,
      note: satisfied ? undefined : diagnostics.get(key) || 'Connection route could not be realized.',
    });
  }
  return out;
}

/**
 * Validate required connection realization.
 * @param {{ realizedConnections?: string[] }} grid
 * @param {{ connections?: Array<{ from: string, to: string, type?: string, required?: boolean }> }} spec
 */
function assertRequiredConnections(grid, spec) {
  const list = spec.connections || [];
  if (list.length === 0) return;
  const realized = new Set(grid.realizedConnections || []);
  const missing = [];
  for (let i = 0; i < list.length; i++) {
    const conn = list[i];
    if (!isRequiredConnection(conn)) continue;
    const key = connectionKey(conn, i);
    if (!realized.has(key)) missing.push(`${conn.from} -> ${conn.to}`);
  }
  if (missing.length > 0) {
    throw new Error(
      `Connection validation failed: ${missing.length} required connection(s) were not realized: ${missing.join(', ')}. ` +
      'Adjust terrain/zone layout or mark these connections optional with "required": false.'
    );
  }
}

/**
 * Validate: connectivity (all walkable reachable) — throw if not. Attach constraintsSatisfied to grid.
 * @param {{ width: number, height: number, cells: (string|null)[][], tiles?: (string|null)[][], terrain?: (string|null)[][] }} gridState
 * @param {{ zones?: Array<{ id: string, position?: string }> }} spec
 * @throws {Error} If connectivity check fails
 */
export function validate(gridState, spec) {
  if (!gridState) return gridState;
  const passable = walkable(gridState);
  const total = countWalkable(gridState, passable);
  if (total === 0) {
    const hardFail = hardFailConnections(spec);
    if (hardFail) {
      assertRequiredConnections(gridState, spec);
    }
    const constraints = buildConstraintLog(gridState, spec);
    constraints.push(...buildConnectionLog(gridState, spec));
    gridState.constraintsSatisfied = constraints;
    return gridState;
  }
  const start = firstWalkable(gridState, passable);
  if (!start) {
    const hardFail = hardFailConnections(spec);
    if (hardFail) {
      assertRequiredConnections(gridState, spec);
    }
    const constraints = buildConstraintLog(gridState, spec);
    constraints.push(...buildConnectionLog(gridState, spec));
    gridState.constraintsSatisfied = constraints;
    return gridState;
  }
  const reached = floodFill(gridState.width, gridState.height, start[0], start[1], passable);
  if (reached.size !== total) {
    throw new Error(
      `Connectivity validation failed: ${reached.size} of ${total} walkable tiles are reachable. ` +
        'Some areas are disconnected (no path between them).'
    );
  }
  const hardFail = hardFailConnections(spec);
  if (hardFail) {
    assertRequiredConnections(gridState, spec);
  }
  const constraints = buildConstraintLog(gridState, spec);
  constraints.push(...buildConnectionLog(gridState, spec));
  gridState.constraintsSatisfied = constraints;
  return gridState;
}
