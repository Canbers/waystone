/**
 * ASCII renderer: one character per tile. When tiles layer exists (M2), use it; else terrain → landmark → zone.
 * @module render-ascii
 */

import { getTerrain, getTile, isInLandmark } from './grid.js';

/** Tile/terrain types to ASCII character. */
const TILE_CHAR = {
  water: '~',
  ocean: '~',
  sea: '~',
  cliffs: '^',
  forest: '*',
  'dense-forest': '*',
  hills: 'n',
  road: '=',
  beach: '.',
  'stone-wall': '#',
  building: '#',
  door: '+',
  grass: ',',
  path: '-',
  alley: '-',
};

/**
 * Render grid to a string (one character per cell). Priority: tiles (M2) → terrain → landmark → zone.
 * @param {{ width: number, height: number, cells: (string|null)[][], terrain?: (string|null)[][], tiles?: (string|null)[][], landmarkFootprints?: Array }} grid
 * @returns {string}
 */
export function renderAscii(grid) {
  const { width, height, cells } = grid;
  const zoneToChar = new Map();
  let nextChar = 0;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const z = cells[y][x];
      if (z && !zoneToChar.has(z)) {
        zoneToChar.set(z, letters[nextChar % letters.length]);
        nextChar++;
      }
    }
  }

  const lines = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < width; x++) {
      const tileType = getTile(grid, x, y);
      if (tileType != null && TILE_CHAR[tileType] !== undefined) {
        row += TILE_CHAR[tileType];
        continue;
      }
      const terrainType = getTerrain(grid, x, y);
      if (terrainType && TILE_CHAR[terrainType] !== undefined) {
        row += TILE_CHAR[terrainType];
        continue;
      }
      if (isInLandmark(grid, x, y)) {
        row += '#';
        continue;
      }
      const z = cells[y][x];
      row += z ? zoneToChar.get(z) ?? '.' : '.';
    }
    lines.push(row);
  }
  return lines.join('\n');
}
