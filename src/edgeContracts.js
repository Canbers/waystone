/**
 * Edge contract export: sparse segment format for all four edges.
 * Used for neighbour generation (M3a export; M3b ingest).
 * @module edgeContracts
 */

import { getTile, getTerrain, getElevation } from './grid.js';

/** @typedef {'north'|'south'|'east'|'west'} EdgeName */

/** Tile types that indicate a connection (road/path) at the edge. */
const CONNECTION_TILE_TYPES = new Set(['road', 'path', 'alley', 'road-wide', 'trail', 'corridor', 'hidden-path', 'hidden-door']);

/**
 * Returns whether a tile type represents a connection (export with connection metadata).
 * @param {string|null} tileType
 * @returns {boolean}
 */
function isConnectionTileType(tileType) {
  if (!tileType) return false;
  if (CONNECTION_TILE_TYPES.has(tileType)) return true;
  if (tileType.includes('road') || tileType.includes('path')) return true;
  return false;
}

/**
 * Get ordered cells along one edge: { index, x, y, terrain, elevation }.
 * Terrain = tile if set, else terrain layer. Index 0..length-1 along the edge.
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][], elevation?: number[][] }} grid
 * @param {EdgeName} edge
 * @returns {{ cells: Array<{ index: number, x: number, y: number, terrain: string|null, elevation: number, tile: string|null }>, length: number }}
 */
export function getEdgeCells(grid, edge) {
  const cells = [];
  const { width, height } = grid;
  if (edge === 'north') {
    for (let x = 0; x < width; x++) {
      const tile = getTile(grid, x, 0);
      const ter = getTerrain(grid, x, 0);
      cells.push({
        index: x,
        x,
        y: 0,
        terrain: tile != null ? tile : ter,
        elevation: getElevation(grid, x, 0),
        tile,
      });
    }
    return { cells, length: width };
  }
  if (edge === 'south') {
    for (let x = 0; x < width; x++) {
      const tile = getTile(grid, x, height - 1);
      const ter = getTerrain(grid, x, height - 1);
      cells.push({
        index: x,
        x,
        y: height - 1,
        terrain: tile != null ? tile : ter,
        elevation: getElevation(grid, x, height - 1),
        tile,
      });
    }
    return { cells, length: width };
  }
  if (edge === 'east') {
    for (let y = 0; y < height; y++) {
      const tile = getTile(grid, width - 1, y);
      const ter = getTerrain(grid, width - 1, y);
      cells.push({
        index: y,
        x: width - 1,
        y,
        terrain: tile != null ? tile : ter,
        elevation: getElevation(grid, width - 1, y),
        tile,
      });
    }
    return { cells, length: height };
  }
  // west
  for (let y = 0; y < height; y++) {
    const tile = getTile(grid, 0, y);
    const ter = getTerrain(grid, 0, y);
    cells.push({
      index: y,
      x: 0,
      y,
      terrain: tile != null ? tile : ter,
      elevation: getElevation(grid, 0, y),
      tile,
    });
  }
  return { cells, length: height };
}

/**
 * Collapse edge cells into sparse segments: merge by terrain (and connection-type) only, not elevation.
 * Elevation varies per tile from noise; using the first cell's elevation per run keeps segments sparse.
 * @param {Array<{ index: number, terrain: string|null, elevation: number, tile: string|null }>} cells
 * @returns {Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }>}
 */
export function cellsToSegments(cells) {
  if (cells.length === 0) return [];
  const segments = [];
  let start = cells[0].index;
  let end = cells[0].index;
  let terrain = cells[0].terrain ?? 'unknown';
  let elevation = cells[0].elevation;
  let isConnection = isConnectionTileType(cells[0].tile ?? cells[0].terrain);

  for (let i = 1; i < cells.length; i++) {
    const c = cells[i];
    const sameTerrain = (c.terrain ?? 'unknown') === terrain;
    const sameConnection = isConnectionTileType(c.tile ?? c.terrain) === isConnection;
    if (sameTerrain && sameConnection) {
      end = c.index;
      continue;
    }
    segments.push(segmentObject(start, end, terrain, elevation, isConnection));
    start = c.index;
    end = c.index;
    terrain = c.terrain ?? 'unknown';
    elevation = c.elevation;
    isConnection = isConnectionTileType(c.tile ?? c.terrain);
  }
  segments.push(segmentObject(start, end, terrain, elevation, isConnection));
  return segments;
}

/**
 * @param {number} start
 * @param {number} end
 * @param {string} terrain
 * @param {number} elevation
 * @param {boolean} isConnection
 * @returns {{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }}
 */
function segmentObject(start, end, terrain, elevation, isConnection) {
  const seg = { start, end, terrain, elevation };
  if (isConnection) seg.connection = { label: terrain };
  return seg;
}

/**
 * Validate that segments cover exactly [0, length-1] with no gaps or overlaps.
 * Segments must be sorted by start. Throws with actionable message if invalid.
 * @param {EdgeName} edgeName
 * @param {Array<{ start: number, end: number }>} segments
 * @param {number} length
 * @throws {Error}
 */
export function validateSegmentCoverage(edgeName, segments, length) {
  if (length <= 0) {
    if (segments.length > 0) {
      throw new Error(`Edge contract ${edgeName}: edge length is ${length} but segments exist.`);
    }
    return;
  }
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error(`Edge contract ${edgeName}: segments must be a non-empty array covering indices 0..${length - 1}.`);
  }
  let prevEnd = -1;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const start = Number(seg.start);
    const end = Number(seg.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
      throw new Error(`Edge contract ${edgeName}: segment ${i} has invalid start/end (start: ${seg.start}, end: ${seg.end}).`);
    }
    if (start !== prevEnd + 1) {
      throw new Error(
        `Edge contract ${edgeName}: segment ${i} starts at ${start} but previous segment ends at ${prevEnd}. ` +
        'Segments must cover the full edge with no gaps or overlaps.'
      );
    }
    prevEnd = end;
  }
  if (prevEnd !== length - 1) {
    throw new Error(
      `Edge contract ${edgeName}: segments end at index ${prevEnd} but edge length is ${length} (expected coverage 0..${length - 1}).`
    );
  }
}

/**
 * Reconstruct per-index edge data from sparse segments. Validates coverage then fills array.
 * @param {EdgeName} edgeName - For error messages
 * @param {Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }>} segments
 * @param {number} length
 * @returns {Array<{ terrain: string, elevation: number, connection?: { label: string } }>}
 */
export function reconstructEdgeFromSegments(edgeName, segments, length) {
  validateSegmentCoverage(edgeName, segments, length);
  const edge = /** @type {Array<{ terrain: string, elevation: number, connection?: { label: string } }>} */ ([]);
  for (const seg of segments) {
    const terrain = typeof seg.terrain === 'string' ? seg.terrain : 'unknown';
    const elevation = Number(seg.elevation);
    const connection = seg.connection;
    for (let i = seg.start; i <= seg.end; i++) {
      edge[i] = { terrain, elevation, ...(connection ? { connection } : {}) };
    }
  }
  return edge;
}

/**
 * Validate that grid's constrained edges match neighbour constraint (terrain + connection alignment).
 * Throws with actionable message on first mismatch.
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][] }} grid
 * @param {{ neighbourConstraints?: Record<string, { segments: Array<{ start: number, end: number, terrain: string, elevation?: number, connection?: { label: string } }> } }} spec
 * @throws {Error}
 */
export function validateBoundaryContinuity(grid, spec) {
  const constraints = spec.neighbourConstraints;
  if (!constraints || typeof constraints !== 'object') return;
  const edgeNames = /** @type {EdgeName[]} */ (['north', 'south', 'east', 'west']);
  for (const edge of edgeNames) {
    const constraint = constraints[edge];
    if (!constraint || !Array.isArray(constraint.segments) || constraint.segments.length === 0) continue;
    const length = edge === 'north' || edge === 'south' ? grid.width : grid.height;
    const expected = reconstructEdgeFromSegments(edge, constraint.segments, length);
    const { cells } = getEdgeCells(grid, edge);
    for (let i = 0; i < expected.length; i++) {
      const exp = expected[i];
      const cell = cells[i];
      const actualTerrain = cell.tile != null ? cell.tile : (cell.terrain ?? 'unknown');
      if (actualTerrain !== exp.terrain) {
        throw new Error(
          `Boundary continuity failed (${edge}): at index ${i} expected terrain "${exp.terrain}" but got "${actualTerrain}". ` +
          'Neighbour constraint must match generated edge.'
        );
      }
      if (exp.connection && !isConnectionTileType(cell.tile ?? cell.terrain)) {
        throw new Error(
          `Boundary connection alignment failed (${edge}): at index ${i} constraint requires a connection (e.g. road) but got "${actualTerrain}". ` +
          'Connection points must align with neighbour.'
        );
      }
    }
  }
}

/**
 * Build canonical sparse edge contracts for all four edges. Attaches segments to grid and validates coverage.
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][], elevation?: number[][] }} grid
 * @param {{ connections?: Array<{ from: string, to: string, type?: string }> }} _spec - reserved for connection labels later
 * @returns {{ north: { segments: Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }> }, south: { segments: Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }> }, east: { segments: Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }> }, west: { segments: Array<{ start: number, end: number, terrain: string, elevation: number, connection?: { label: string } }> } }}
 */
export function exportEdgeContracts(grid, _spec) {
  const edgeNames = /** @type {EdgeName[]} */ (['north', 'south', 'east', 'west']);
  const result = { north: { segments: [] }, south: { segments: [] }, east: { segments: [] }, west: { segments: [] } };
  for (const edge of edgeNames) {
    const { cells, length } = getEdgeCells(grid, edge);
    const segments = cellsToSegments(cells);
    validateSegmentCoverage(edge, segments, length);
    result[edge].segments = segments;
  }
  return result;
}
