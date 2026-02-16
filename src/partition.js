/**
 * Partition stage: assign grid cells to zones using weighted quadrant layout.
 * Terrain-aware: cells with water/ocean terrain are left unzoned so zones (e.g. docks) stay on land.
 * @module partition
 */

import { setCell, getTerrain } from './grid.js';

/** Terrain types that are not assigned to zones (water edges stay unzoned). */
const NON_ZONE_TERRAIN = new Set(['water', 'ocean', 'sea']);

/** @typedef {'north'|'south'|'east'|'west'|'center'} QuadrantName */

/**
 * Which quadrant a cell (x, y) belongs to. Regions: north/south = top/bottom third,
 * east/west = right/left third, center = middle rectangle.
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {QuadrantName}
 */
function getQuadrant(x, y, width, height) {
  const wThird = width / 3;
  const hThird = height / 3;
  const inLeft = x < wThird;
  const inRight = x >= width - wThird;
  const inTop = y < hThird;
  const inBottom = y >= height - hThird;
  if (inTop && !inLeft && !inRight) return 'north';
  if (inBottom && !inLeft && !inRight) return 'south';
  if (inLeft) return 'west';
  if (inRight) return 'east';
  return 'center';
}

/**
 * Build a map from position → zone ids (array for multiple zones per quadrant).
 * @param {{ id: string, position?: string }[]} zones
 * @returns {Record<QuadrantName, string[]>}
 */
function zonesByPosition(zones) {
  /** @type {Record<QuadrantName, string[]>} */
  const map = {
    north: [],
    south: [],
    east: [],
    west: [],
    center: [],
  };
  for (const z of zones) {
    const key = /** @type {QuadrantName} */ (z.position ?? 'center');
    map[key].push(z.id);
  }
  return map;
}

/**
 * Partition stage: fill grid with zone ids by quadrant.
 * Cells with water/ocean terrain are left null (terrain-aware: docks zone is land only).
 * @param {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][] }} gridState
 * @param {{ zones: Array<{ id: string, position?: string }> }} spec
 * @param {() => number} _rng - Reserved for weighted splits later.
 * @returns {typeof gridState}
 */
export function partition(gridState, spec, _rng) {
  const posToZoneIds = zonesByPosition(spec.zones);
  const { width, height } = gridState;
  /** @type {Record<QuadrantName, Array<[number, number]>>} */
  const cellsByQuadrant = {
    north: [],
    south: [],
    east: [],
    west: [],
    center: [],
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const terrainType = getTerrain(gridState, x, y);
      if (terrainType && NON_ZONE_TERRAIN.has(terrainType)) {
        setCell(gridState, x, y, null);
        continue;
      }
      const quad = getQuadrant(x, y, width, height);
      cellsByQuadrant[quad].push([x, y]);
    }
  }

  // Deterministic split: if multiple zones share a position/quadrant, distribute
  // the available cells in row-major order round-robin across those zones.
  /** @type {Map<string, number>} */
  const zoneCounts = new Map();
  for (const z of spec.zones) zoneCounts.set(z.id, 0);

  /** @type {QuadrantName[]} */
  const quadrantOrder = ['north', 'south', 'east', 'west', 'center'];
  for (const quad of quadrantOrder) {
    const ids = posToZoneIds[quad];
    const cells = cellsByQuadrant[quad];
    if (ids.length === 0) {
      for (const [x, y] of cells) setCell(gridState, x, y, null);
      continue;
    }
    for (let i = 0; i < cells.length; i++) {
      const zoneId = ids[i % ids.length];
      const [x, y] = cells[i];
      setCell(gridState, x, y, zoneId);
      zoneCounts.set(zoneId, (zoneCounts.get(zoneId) ?? 0) + 1);
    }
  }

  const emptyZones = spec.zones
    .map((z) => z.id)
    .filter((zoneId) => (zoneCounts.get(zoneId) ?? 0) === 0);
  if (emptyZones.length > 0) {
    throw new Error(
      `Partition: zones with zero assigned cells: ${emptyZones.map((z) => `"${z}"`).join(', ')}. ` +
      'Adjust zone positions/count or terrain edges so each zone has available land cells.'
    );
  }

  return gridState;
}
