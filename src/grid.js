/**
 * Grid data structure: 2D tile grid + metadata.
 * cells = zone id per cell. Optional: terrain (terrain type string), elevation (number), landmarkFootprints (array).
 * @module grid
 */

/**
 * Create an empty grid of the given dimensions. Cells are null (no zone).
 * @param {number} width
 * @param {number} height
 * @returns {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][], elevation?: number[][], landmarkFootprints?: Array<{ name: string, zoneId: string, x: number, y: number, width: number, height: number }> }}
 */
export function createGrid(width, height) {
  const cells = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => null)
  );
  return { width, height, cells };
}

/**
 * Ensure grid has a terrain layer (2D array of string|null). Creates it if missing.
 * @param {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][] }} grid
 */
export function ensureTerrainLayer(grid) {
  if (grid.terrain) return;
  grid.terrain = Array.from({ length: grid.height }, () =>
    Array.from({ length: grid.width }, () => null)
  );
}

/**
 * Ensure grid has an elevation layer (2D array of numbers). Creates it if missing.
 * @param {{ width: number, height: number, elevation?: number[][] }} grid
 */
export function ensureElevationLayer(grid) {
  if (grid.elevation) return;
  grid.elevation = Array.from({ length: grid.height }, () =>
    Array.from({ length: grid.width }, () => 0)
  );
}

/**
 * Get terrain type at (x, y). Returns null if no terrain layer or cell not set.
 * @param {{ terrain?: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {string|null}
 */
export function getTerrain(grid, x, y) {
  if (!grid.terrain) return null;
  return grid.terrain[y][x];
}

/**
 * Set terrain type at (x, y). Ensures terrain layer exists.
 * @param {{ width: number, height: number, terrain?: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @param {string|null} terrainType
 */
export function setTerrain(grid, x, y, terrainType) {
  ensureTerrainLayer(grid);
  grid.terrain[y][x] = terrainType;
}

/**
 * Get elevation at (x, y). Returns 0 if no elevation layer.
 * @param {{ elevation?: number[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function getElevation(grid, x, y) {
  if (!grid.elevation) return 0;
  return grid.elevation[y][x];
}

/**
 * Set elevation at (x, y). Ensures elevation layer exists.
 * @param {{ width: number, height: number, elevation?: number[][] }} grid
 * @param {number} x
 * @param {number} y
 * @param {number} value
 */
export function setElevation(grid, x, y, value) {
  ensureElevationLayer(grid);
  grid.elevation[y][x] = value;
}

/**
 * Return whether the cell at (x,y) is inside any landmark footprint.
 * @param {{ landmarkFootprints?: Array<{ x: number, y: number, width: number, height: number }> }} grid
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isInLandmark(grid, x, y) {
  if (!grid.landmarkFootprints) return false;
  for (const fp of grid.landmarkFootprints) {
    if (x >= fp.x && x < fp.x + fp.width && y >= fp.y && y < fp.y + fp.height) return true;
  }
  return false;
}

/**
 * Set the zone id at (x, y). Bounds are not checked (caller's responsibility).
 * @param {{ cells: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @param {string|null} zoneId
 */
export function setCell(grid, x, y, zoneId) {
  grid.cells[y][x] = zoneId;
}

/**
 * Get the zone id at (x, y).
 * @param {{ cells: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {string|null}
 */
export function getCell(grid, x, y) {
  return grid.cells[y][x];
}

// --- M2: Tiles layer (semantic tile types for fill/connect output) ---

/** Terrain/tile types that block movement (not walkable). */
const BLOCKING_TYPES = new Set([
  'water', 'ocean', 'sea', 'cliffs', 'stone-wall', 'building', 'forest', 'dense-forest',
]);

/**
 * Ensure grid has a tiles layer (2D array of string|null). Creates it if missing.
 * @param {{ width: number, height: number, tiles?: (string|null)[][] }} grid
 */
export function ensureTilesLayer(grid) {
  if (grid.tiles) return;
  grid.tiles = Array.from({ length: grid.height }, () =>
    Array.from({ length: grid.width }, () => null)
  );
}

/**
 * Get tile type at (x, y). Returns null if no tiles layer or cell not set.
 * @param {{ tiles?: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {string|null}
 */
export function getTile(grid, x, y) {
  if (!grid.tiles) return null;
  return grid.tiles[y][x];
}

/**
 * Set tile type at (x, y). Ensures tiles layer exists.
 * @param {{ width: number, height: number, tiles?: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @param {string|null} tileType
 */
export function setTile(grid, x, y, tileType) {
  ensureTilesLayer(grid);
  grid.tiles[y][x] = tileType;
}

/**
 * Return whether a tile type is walkable (can be traversed in pathfinding).
 * @param {string|null} tileType
 * @returns {boolean}
 */
export function isWalkableTileType(tileType) {
  if (tileType === null || tileType === undefined) return true;
  return !BLOCKING_TYPES.has(tileType);
}

/**
 * Return whether the cell at (x, y) is walkable. Uses tiles layer if present, else terrain.
 * Landmark interior is not considered here — fill stage sets tiles (building/door).
 * @param {{ width: number, height: number, tiles?: (string|null)[][], terrain?: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isWalkable(grid, x, y) {
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return false;
  const tile = getTile(grid, x, y);
  if (tile !== null && tile !== undefined) return isWalkableTileType(tile);
  const terrainType = getTerrain(grid, x, y);
  return !terrainType || isWalkableTileType(terrainType);
}

// --- M2: Route skeleton (coarse route reservation for Pass 1) ---

/**
 * Ensure grid has routeSkeleton layer (2D boolean). Creates if missing.
 * @param {{ width: number, height: number, routeSkeleton?: boolean[][] }} grid
 */
export function ensureRouteSkeletonLayer(grid) {
  if (grid.routeSkeleton) return;
  grid.routeSkeleton = Array.from({ length: grid.height }, () =>
    Array.from({ length: grid.width }, () => false)
  );
}

/**
 * Return whether (x, y) is part of the route skeleton.
 * @param {{ routeSkeleton?: boolean[][] }} grid
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isRouteSkeleton(grid, x, y) {
  if (!grid.routeSkeleton) return false;
  return grid.routeSkeleton[y][x] === true;
}

/**
 * Mark (x, y) as part of the route skeleton.
 * @param {{ width: number, height: number, routeSkeleton?: boolean[][] }} grid
 * @param {number} x
 * @param {number} y
 */
export function setRouteSkeleton(grid, x, y) {
  ensureRouteSkeletonLayer(grid);
  grid.routeSkeleton[y][x] = true;
}
