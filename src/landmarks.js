/**
 * Landmark stage: place rectangular footprints in their assigned zones.
 * Size categories: small, medium, large. Pure: (gridState, spec, rng) → gridState.
 * @module landmarks
 */

import { getCell } from './grid.js';
import { toFloat } from './rng.js';

/** @type {Record<string, [number, number]>} size category → [min, max] tile extent (width and height) */
const SIZE_RANGES = {
  small: [2, 4],
  medium: [4, 6],
  large: [6, 10],
};
const SIZE_FALLBACKS = {
  large: ['large', 'medium', 'small'],
  medium: ['medium', 'small'],
  small: ['small'],
};

/**
 * Pick width and height for a size category. Uses rng for variation.
 * @param {string} sizeCategory - 'small' | 'medium' | 'large'
 * @param {() => number} rng
 * @returns {{ width: number, height: number }}
 */
function dimensionsForSize(sizeCategory, rng) {
  const range = SIZE_RANGES[sizeCategory] ?? SIZE_RANGES.medium;
  const [min, max] = range;
  const w = min + Math.floor(toFloat(rng()) * (max - min + 1));
  const h = min + Math.floor(toFloat(rng()) * (max - min + 1));
  return { width: Math.max(1, w), height: Math.max(1, h) };
}

/**
 * Collect all (x, y) cells that belong to zoneId.
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {string} zoneId
 * @returns {Array<[number, number]>}
 */
function cellsInZone(grid, zoneId) {
  const out = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (getCell(grid, x, y) === zoneId) out.push([x, y]);
    }
  }
  return out;
}

/**
 * Check if rectangle (x, y, w, h) fits entirely in zone (all cells in rect have zoneId).
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} zoneId
 * @returns {boolean}
 */
function rectFitsInZone(grid, x, y, w, h, zoneId) {
  if (x + w > grid.width || y + h > grid.height || x < 0 || y < 0) return false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (getCell(grid, x + dx, y + dy) !== zoneId) return false;
    }
  }
  return true;
}

/**
 * Find candidate top-left positions where (w, h) fits in zone. Prefer positions that don't overlap existing footprints.
 * @param {{ width: number, height: number, cells: (string|null)[][] }} grid
 * @param {string} zoneId
 * @param {number} w
 * @param {number} h
 * @param {Array<{ x: number, y: number, width: number, height: number }>} excludeRects - existing footprints to avoid overlap
 * @returns {Array<[number, number]>}
 */
function candidatePositions(grid, zoneId, w, h, excludeRects) {
  const candidates = [];
  for (let y = 0; y <= grid.height - h; y++) {
    for (let x = 0; x <= grid.width - w; x++) {
      if (!rectFitsInZone(grid, x, y, w, h, zoneId)) continue;
      const overlaps = excludeRects.some(
        (r) =>
          x < r.x + r.width &&
          x + w > r.x &&
          y < r.y + r.height &&
          y + h > r.y
      );
      if (overlaps) continue;
      candidates.push([x, y]);
    }
  }
  return candidates;
}

/**
 * Landmark stage: place each landmark as a rectangle in its zone.
 * @param {{ width: number, height: number, cells: (string|null)[][], landmarkFootprints?: Array<{ name: string, zoneId: string, x: number, y: number, width: number, height: number }> }} gridState
 * @param {{ landmarks?: Array<{ name: string, zone: string, size: string }> }} spec
 * @param {() => number} rng
 * @returns {typeof gridState}
 */
export function landmarks(gridState, spec, rng) {
  if (!gridState) return gridState;
  const list = spec.landmarks;
  if (!Array.isArray(list) || list.length === 0) {
    gridState.landmarkFootprints = gridState.landmarkFootprints ?? [];
    gridState.landmarkDiagnostics = gridState.landmarkDiagnostics ?? [];
    return gridState;
  }

  if (!gridState.landmarkFootprints) gridState.landmarkFootprints = [];
  if (!gridState.landmarkDiagnostics) gridState.landmarkDiagnostics = [];
  const footprints = gridState.landmarkFootprints;
  const hardFail =
    typeof spec?.validation?.hardFailLandmarks === 'boolean'
      ? spec.validation.hardFailLandmarks
      : true;

  for (let i = 0; i < list.length; i++) {
    const lm = list[i];
    const name = lm.name && String(lm.name);
    const zoneId = lm.zone && String(lm.zone);
    const sizeCat = (lm.size && String(lm.size)) || 'medium';
    const required = lm.required !== false;
    if (!name || !zoneId) continue;

    const trySizes = SIZE_FALLBACKS[sizeCat] || SIZE_FALLBACKS.medium;
    let placed = false;
    for (const candidateSize of trySizes) {
      // Deterministic retry budget per size bucket for shape variation.
      for (let attempt = 0; attempt < 4; attempt++) {
        const { width: w, height: h } = dimensionsForSize(candidateSize, rng);
        const candidates = candidatePositions(gridState, zoneId, w, h, footprints);
        if (candidates.length === 0) continue;
        const idx = Math.floor(toFloat(rng()) * candidates.length);
        const [x, y] = candidates[idx];
        footprints.push({ name, zoneId, x, y, width: w, height: h });
        gridState.landmarkDiagnostics.push({
          name,
          zoneId,
          required,
          success: true,
          requestedSize: sizeCat,
          usedSize: candidateSize,
        });
        placed = true;
        break;
      }
      if (placed) break;
    }

    if (placed) continue;

    const zoneCellCount = cellsInZone(gridState, zoneId).length;
    const diag = {
      name,
      zoneId,
      required,
      success: false,
      requestedSize: sizeCat,
      reason: zoneCellCount === 0
        ? `zone "${zoneId}" has no assigned cells`
        : `no available rectangle for ${sizeCat} landmark in zone "${zoneId}"`,
    };
    gridState.landmarkDiagnostics.push(diag);
    if (required && hardFail) {
      throw new Error(
        `Landmarks: required landmark "${name}" could not be placed in zone "${zoneId}" (${diag.reason}). ` +
        'Increase map size, reduce landmark size, or mark landmark as optional with "required": false.'
      );
    }
  }

  return gridState;
}
