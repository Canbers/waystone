/**
 * Grid data structure tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  createGrid,
  setCell,
  getCell,
  ensureTerrainLayer,
  setTerrain,
  getTerrain,
  ensureElevationLayer,
  setElevation,
  getElevation,
  isInLandmark,
} from '../src/grid.js';

describe('createGrid', () => {
  it('creates grid with correct dimensions and null cells', () => {
    const g = createGrid(5, 3);
    assert.strictEqual(g.width, 5);
    assert.strictEqual(g.height, 3);
    assert.strictEqual(g.cells.length, 3);
    assert.strictEqual(g.cells[0].length, 5);
    assert.strictEqual(getCell(g, 0, 0), null);
  });
});

describe('setCell / getCell', () => {
  it('sets and gets zone id', () => {
    const g = createGrid(4, 4);
    setCell(g, 2, 1, 'market');
    assert.strictEqual(getCell(g, 2, 1), 'market');
    assert.strictEqual(getCell(g, 0, 0), null);
  });
});

describe('terrain layer', () => {
  it('ensureTerrainLayer creates terrain grid', () => {
    const g = createGrid(3, 3);
    ensureTerrainLayer(g);
    assert.strictEqual(g.terrain.length, 3);
    assert.strictEqual(g.terrain[0].length, 3);
    assert.strictEqual(getTerrain(g, 1, 1), null);
  });

  it('setTerrain / getTerrain', () => {
    const g = createGrid(4, 4);
    setTerrain(g, 0, 0, 'ocean');
    assert.strictEqual(getTerrain(g, 0, 0), 'ocean');
    assert.strictEqual(getTerrain(g, 1, 1), null);
  });
});

describe('elevation layer', () => {
  it('ensureElevationLayer creates elevation grid', () => {
    const g = createGrid(2, 2);
    ensureElevationLayer(g);
    assert.strictEqual(g.elevation.length, 2);
    assert.strictEqual(getElevation(g, 0, 0), 0);
  });

  it('setElevation / getElevation', () => {
    const g = createGrid(2, 2);
    setElevation(g, 1, 0, 0.5);
    assert.strictEqual(getElevation(g, 1, 0), 0.5);
  });
});

describe('isInLandmark', () => {
  it('returns false when no footprints', () => {
    const g = createGrid(5, 5);
    assert.strictEqual(isInLandmark(g, 2, 2), false);
  });

  it('returns true inside footprint', () => {
    const g = createGrid(10, 10);
    g.landmarkFootprints = [{ name: 'Castle', zoneId: 'noble', x: 2, y: 2, width: 3, height: 3 }];
    assert.strictEqual(isInLandmark(g, 2, 2), true);
    assert.strictEqual(isInLandmark(g, 4, 4), true);
    assert.strictEqual(isInLandmark(g, 5, 5), false);
  });
});
