/**
 * Fill stage (Pass 2): zone detail fill with 3–4 strategies (dense-buildings, sparse-buildings, natural, open).
 * Respects landmark footprints and route skeleton. Building templates: rectangles with one door each.
 * Pure: (gridState, spec, rng) → gridState.
 * @module fill
 */

import {
  getCell,
  getTerrain,
  setTile,
  ensureTilesLayer,
  isInLandmark,
  isRouteSkeleton,
} from './grid.js';
import { toFloat } from './rng.js';

const BLOCKING_TERRAIN = new Set(['water', 'ocean', 'sea', 'cliffs', 'forest', 'dense-forest']);

/** Map zone density/type to fill strategy. */
const DEFAULT_STRATEGY = 'open';

/**
 * Resolve fill strategy for a zone. Uses zone.density and zone.type if present.
 * @param {{ density?: string, type?: string }} zone
 * @returns {'dense-buildings'|'sparse-buildings'|'natural'|'open'}
 */
function strategyForZone(zone) {
  const d = (zone.density || '').toLowerCase();
  const t = (zone.type || '').toLowerCase();
  if (d === 'high' && (t === 'commercial' || t === 'residential' || !t)) return 'dense-buildings';
  if (d === 'medium' || d === 'high') return 'sparse-buildings';
  if (t === 'clearing' || t === 'open-chamber' || t === 'cave-natural') return 'natural';
  return 'open';
}

/**
 * Initialize tiles layer from terrain (blocking terrain types get their tile set).
 * @param {{ width: number, height: number, terrain?: (string|null)[][], tiles?: (string|null)[][] }} grid
 */
function initTilesFromTerrain(grid) {
  ensureTilesLayer(grid);
  if (!grid.terrain) return;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const t = grid.terrain[y][x];
      if (t && BLOCKING_TERRAIN.has(t)) setTile(grid, x, y, t);
    }
  }
}

/**
 * Set landmark footprint cells to 'building', and one perimeter cell to 'door'.
 * @param {{ width: number, height: number, tiles?: (string|null)[][], landmarkFootprints?: Array<{ x: number, y: number, width: number, height: number }> }} grid
 */
function fillLandmarkFootprints(grid) {
  if (!grid.landmarkFootprints) return;
  for (const fp of grid.landmarkFootprints) {
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dx = 0; dx < fp.width; dx++) {
        setTile(grid, fp.x + dx, fp.y + dy, 'building');
      }
    }
    const { x, y, width, height } = fp;
    const doorCandidates = [];
    if (y > 0) for (let dx = 0; dx < width; dx++) doorCandidates.push([x + dx, y]);
    if (y + height < grid.height) for (let dx = 0; dx < width; dx++) doorCandidates.push([x + dx, y + height - 1]);
    if (x > 0) for (let dy = 0; dy < height; dy++) doorCandidates.push([x, y + dy]);
    if (x + width < grid.width) for (let dy = 0; dy < height; dy++) doorCandidates.push([x + width - 1, y + dy]);
    if (doorCandidates.length > 0) {
      const [dx, dy] = doorCandidates[Math.floor(doorCandidates.length / 2)];
      setTile(grid, dx, dy, 'door');
    }
  }
}

/** Margin in cells around route skeleton where we don't place buildings (keeps roads connected). */
const SKELETON_MARGIN = 3;

/**
 * True if (x,y) is within SKELETON_MARGIN of route skeleton.
 * @param {{ width: number, height: number, routeSkeleton?: boolean[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function withinSkeletonMargin(grid, x, y) {
  if (!grid.routeSkeleton) return false;
  const w = grid.width, h = grid.height;
  for (let dy = -SKELETON_MARGIN; dy <= SKELETON_MARGIN; dy++) {
    for (let dx = -SKELETON_MARGIN; dx <= SKELETON_MARGIN; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && grid.routeSkeleton[ny][nx]) return true;
    }
  }
  return false;
}

/**
 * Collect (x,y) of zone cells that are fillable: not terrain-blocked, not landmark, not route skeleton (or adjacent).
 * @param {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][], routeSkeleton?: boolean[][] }} grid
 * @param {string} zoneId
 * @returns {[number, number][]}
 */
function fillableCells(grid, zoneId) {
  const out = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (getCell(grid, x, y) !== zoneId) continue;
      if (getTerrain(grid, x, y) && BLOCKING_TERRAIN.has(getTerrain(grid, x, y))) continue;
      if (isInLandmark(grid, x, y) || (grid.routeSkeleton && grid.routeSkeleton[y][x])) continue;
      if (withinSkeletonMargin(grid, x, y)) continue;
      out.push([x, y]);
    }
  }
  return out;
}

/**
 * Check if rectangle (x,y,w,h) fits in the set of fillable cells (as Set of "x,y").
 * @param {Set<string>} fillableSet
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {boolean}
 */
function rectFitsInFillable(fillableSet, x, y, w, h) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (!fillableSet.has(`${x + dx},${y + dy}`)) return false;
    }
  }
  return true;
}

/**
 * Count adjacent cells that are in fillableSet (open space) for connectivity.
 * @param {number} cx
 * @param {number} cy
 * @param {number} width
 * @param {number} height
 * @param {Set<string>} fillableSet
 * @returns {number}
 */
function openNeighbors(cx, cy, width, height, fillableSet) {
  let n = 0;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const nx = cx + dx, ny = cy + dy;
    if (nx >= 0 && nx < width && ny >= 0 && ny < height && fillableSet.has(`${nx},${ny}`)) n++;
  }
  return n;
}

/**
 * Place one building (w x h) with a door. Door faces the side with most open (fillable) neighbors.
 * @param {{ width: number, height: number }} grid
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {Set<string>} fillableSet
 */
function placeBuilding(grid, x, y, w, h, fillableSet) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setTile(grid, x + dx, y + dy, 'building');
      fillableSet.delete(`${x + dx},${y + dy}`);
    }
  }
  const doorCandidates = [];
  if (y > 0) for (let dx = 0; dx < w; dx++) doorCandidates.push([x + dx, y]);
  if (y + h < grid.height) for (let dx = 0; dx < w; dx++) doorCandidates.push([x + dx, y + h - 1]);
  if (x > 0) for (let dy = 0; dy < h; dy++) doorCandidates.push([x, y + dy]);
  if (x + w < grid.width) for (let dy = 0; dy < h; dy++) doorCandidates.push([x + w - 1, y + dy]);
  if (doorCandidates.length > 0) {
    let best = doorCandidates[0];
    let bestOpen = openNeighbors(best[0], best[1], grid.width, grid.height, fillableSet);
    for (let i = 1; i < doorCandidates.length; i++) {
      const [cx, cy] = doorCandidates[i];
      const open = openNeighbors(cx, cy, grid.width, grid.height, fillableSet);
      if (open > bestOpen) {
        best = [cx, cy];
        bestOpen = open;
      }
    }
    setTile(grid, best[0], best[1], 'door');
    fillableSet.delete(`${best[0]},${best[1]}`);
  }
}

/**
 * Building size ranges per strategy: [minW, maxW, minH, maxH].
 * @type {Record<string, [number, number, number, number]>}
 */
const BUILDING_SIZES = {
  'dense-buildings': [2, 3, 2, 4],
  'sparse-buildings': [3, 5, 3, 5],
};

/**
 * Try to place buildings in zone. Modifies grid and fillableSet.
 * @param {{ width: number, height: number }} grid
 * @param {string} zoneId
 * @param {[number, number][]} cells
 * @param {Set<string>} fillableSet
 * @param {'dense-buildings'|'sparse-buildings'} strategy
 * @param {() => number} rng
 */
function placeBuildingsInZone(grid, zoneId, cells, fillableSet, strategy, rng) {
  const sizes = BUILDING_SIZES[strategy];
  if (!sizes) return;
  const [minW, maxW, minH, maxH] = sizes;
  const maxBuildings = strategy === 'dense-buildings' ? 12 : 5;
  let placed = 0;
  const tries = 200;
  for (let t = 0; t < tries && placed < maxBuildings; t++) {
    const w = minW + Math.floor(toFloat(rng()) * (maxW - minW + 1));
    const h = minH + Math.floor(toFloat(rng()) * (maxH - minH + 1));
    const candidates = [];
    for (const [x, y] of cells) {
      if (rectFitsInFillable(fillableSet, x, y, w, h)) candidates.push([x, y]);
    }
    if (candidates.length === 0) continue;
    const [x, y] = candidates[Math.floor(toFloat(rng()) * candidates.length)];
    placeBuilding(grid, x, y, w, h, fillableSet);
    placed++;
  }
}

/**
 * Fill stage: terrain → tiles, landmark buildings+doors, then per-zone strategy (buildings or grass).
 * @param {import('./grid.js').GridState} gridState
 * @param {{ zones?: Array<{ id: string, density?: string, type?: string }>, landmarks?: unknown[] }} spec
 * @param {() => number} rng
 * @returns {typeof gridState}
 */
export function fill(gridState, spec, rng) {
  if (!gridState) return gridState;
  initTilesFromTerrain(gridState);
  fillLandmarkFootprints(gridState);

  const zones = spec.zones || [];
  for (const zone of zones) {
    const strategy = strategyForZone(zone);
    const cells = fillableCells(gridState, zone.id);
    const fillableSet = new Set(cells.map(([x, y]) => `${x},${y}`));
    if (strategy === 'dense-buildings' || strategy === 'sparse-buildings') {
      placeBuildingsInZone(gridState, zone.id, cells, fillableSet, strategy, rng);
    }
    for (const key of fillableSet) {
      const [x, y] = key.split(',').map(Number);
      if (gridState.tiles[y][x] === null || gridState.tiles[y][x] === undefined) {
        setTile(gridState, x, y, 'grass');
      }
    }
  }

  return gridState;
}
