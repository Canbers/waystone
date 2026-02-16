/**
 * Terrain stage: paint edges from spec (or neighbour constraints), apply elevation bias, optional noise.
 * When spec.neighbourConstraints[edge] is present, that edge is painted from reconstructed segments.
 * Pure: (gridState, spec, rng) → gridState.
 * @module terrain
 */

import { ensureTerrainLayer, ensureElevationLayer, setTerrain, setElevation } from './grid.js';
import { reconstructEdgeFromSegments } from './edgeContracts.js';

/** @typedef {'north'|'south'|'east'|'west'} EdgeName */

/**
 * Deterministic 2D noise in [0, 1] from coordinates and stage-local seed.
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number}
 */
function noise2d(x, y, seed) {
  let h = seed >>> 0;
  h = Math.imul(h ^ (x >>> 0), 16777619);
  h = Math.imul(h ^ (y >>> 0), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Paint one edge of the grid with a terrain type. Depth = 1 row or 1 column.
 * @param {{ width: number, height: number }} grid
 * @param {EdgeName} edge
 * @param {string} terrainType
 */
function paintEdge(grid, edge, terrainType) {
  ensureTerrainLayer(grid);
  const { width, height } = grid;
  if (edge === 'north') {
    for (let x = 0; x < width; x++) setTerrain(grid, x, 0, terrainType);
  } else if (edge === 'south') {
    for (let x = 0; x < width; x++) setTerrain(grid, x, height - 1, terrainType);
  } else if (edge === 'west') {
    for (let y = 0; y < height; y++) setTerrain(grid, 0, y, terrainType);
  } else if (edge === 'east') {
    for (let y = 0; y < height; y++) setTerrain(grid, width - 1, y, terrainType);
  }
}

/**
 * Paint one edge from reconstructed per-index data (neighbour constraint). Sets terrain and elevation.
 * @param {{ width: number, height: number }} grid
 * @param {EdgeName} edge
 * @param {Array<{ terrain: string, elevation: number }>} edgeData
 */
function paintEdgeFromReconstructed(grid, edge, edgeData) {
  ensureTerrainLayer(grid);
  ensureElevationLayer(grid);
  const { width, height } = grid;
  if (edge === 'north') {
    for (let x = 0; x < width; x++) {
      const d = edgeData[x];
      if (d) {
        setTerrain(grid, x, 0, d.terrain);
        setElevation(grid, x, 0, d.elevation);
      }
    }
  } else if (edge === 'south') {
    for (let x = 0; x < width; x++) {
      const d = edgeData[x];
      if (d) {
        setTerrain(grid, x, height - 1, d.terrain);
        setElevation(grid, x, height - 1, d.elevation);
      }
    }
  } else if (edge === 'west') {
    for (let y = 0; y < height; y++) {
      const d = edgeData[y];
      if (d) {
        setTerrain(grid, 0, y, d.terrain);
        setElevation(grid, 0, y, d.elevation);
      }
    }
  } else if (edge === 'east') {
    for (let y = 0; y < height; y++) {
      const d = edgeData[y];
      if (d) {
        setTerrain(grid, width - 1, y, d.terrain);
        setElevation(grid, width - 1, y, d.elevation);
      }
    }
  }
}

/**
 * Apply elevation bias to the elevation layer. Modifies in place.
 * @param {{ width: number, height: number }} grid
 * @param {string} bias - e.g. 'north-high', 'south-high', 'center-high'
 */
function applyElevationBias(grid, bias) {
  ensureElevationLayer(grid);
  const { width, height } = grid;
  const norm = (v) => Math.max(0, Math.min(1, v));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let b = 0;
      if (bias === 'north-high') {
        b = 1 - y / (height - 1 || 1);
      } else if (bias === 'south-high') {
        b = y / (height - 1 || 1);
      } else if (bias === 'center-high') {
        const cx = x / (width - 1 || 1) - 0.5;
        const cy = y / (height - 1 || 1) - 0.5;
        b = 1 - Math.min(1, Math.hypot(cx, cy) * 2);
      } else if (bias === 'east-high') {
        b = x / (width - 1 || 1);
      } else if (bias === 'west-high') {
        b = 1 - x / (width - 1 || 1);
      }
      const current = grid.elevation[y][x];
      grid.elevation[y][x] = norm(current + b * 0.5);
    }
  }
}

/**
 * Terrain stage: paint edges from spec.terrain.edges or spec.neighbourConstraints, apply elevation bias and basic noise.
 * Edges with neighbourConstraints are painted from reconstructed segments; others from terrain.edges.
 * @param {{ width: number, height: number, cells: (string|null)[][] }} gridState
 * @param {{ terrain?: { edges?: Record<string, { type?: string }>, features?: Array<{ type: string, bias?: string }> }, neighbourConstraints?: Record<string, { segments: Array<{ start: number, end: number, terrain: string, elevation?: number }> } }} spec
 * @param {() => number} rng
 * @returns {typeof gridState}
 */
export function terrain(gridState, spec, rng) {
  if (!gridState) return gridState;
  const terrainSpec = spec.terrain;
  const neighbourConstraints = spec.neighbourConstraints;
  const edgeList = /** @type {EdgeName[]} */ (['north', 'south', 'east', 'west']);

  for (const edge of edgeList) {
    const constraint = neighbourConstraints?.[edge];
    const hasConstraint = constraint && Array.isArray(constraint.segments) && constraint.segments.length > 0;
    if (hasConstraint) {
      const length = edge === 'north' || edge === 'south' ? gridState.width : gridState.height;
      const edgeData = reconstructEdgeFromSegments(edge, constraint.segments, length);
      paintEdgeFromReconstructed(gridState, edge, edgeData);
    } else if (terrainSpec && typeof terrainSpec === 'object') {
      const edges = terrainSpec.edges;
      if (edges && typeof edges === 'object') {
        const all = edges.all;
        const desc = edges[edge] ?? all;
        if (desc && typeof desc === 'object' && typeof desc.type === 'string') {
          paintEdge(gridState, edge, desc.type);
        }
      }
    }
  }

  ensureElevationLayer(gridState);
  const { width, height } = gridState;
  const noiseSeed = rng();
  // Basic elevation from noise (low amplitude)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const n = noise2d(x, y, noiseSeed);
      setElevation(gridState, x, y, n * 0.2);
    }
  }

  const features = terrainSpec?.features;
  if (Array.isArray(features)) {
    for (const f of features) {
      if (f && f.type === 'elevation' && typeof f.bias === 'string') {
        applyElevationBias(gridState, f.bias);
      }
    }
  }

  return gridState;
}
