/**
 * Terrain stage tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createGrid } from '../src/grid.js';
import { terrain } from '../src/terrain.js';
import { getTerrain, getElevation } from '../src/grid.js';
import { stageRng } from '../src/rng.js';

describe('terrain stage', () => {
  it('no-ops when spec has no terrain', () => {
    const grid = createGrid(10, 10);
    const spec = { seed: 1, terrain: undefined };
    const out = terrain(grid, spec, stageRng(1, 'terrain'));
    assert.strictEqual(out, grid);
    assert.strictEqual(grid.terrain, undefined);
  });

  it('paints west edge with ocean', () => {
    const grid = createGrid(20, 15);
    const spec = {
      seed: 1,
      terrain: { edges: { west: { type: 'ocean' } } },
    };
    terrain(grid, spec, stageRng(1, 'terrain'));
    for (let y = 0; y < 15; y++) {
      assert.strictEqual(getTerrain(grid, 0, y), 'ocean');
    }
    assert.strictEqual(getTerrain(grid, 1, 0), null);
  });

  it('paints north and south edges', () => {
    const grid = createGrid(10, 8);
    const spec = {
      seed: 1,
      terrain: { edges: { north: { type: 'cliffs' }, south: { type: 'road' } } },
    };
    terrain(grid, spec, stageRng(1, 'terrain'));
    for (let x = 0; x < 10; x++) {
      assert.strictEqual(getTerrain(grid, x, 0), 'cliffs');
      assert.strictEqual(getTerrain(grid, x, 7), 'road');
    }
  });

  it('paints all edges with "all"', () => {
    const grid = createGrid(5, 5);
    const spec = { seed: 1, terrain: { edges: { all: { type: 'forest' } } } };
    terrain(grid, spec, stageRng(1, 'terrain'));
    for (let x = 0; x < 5; x++) {
      assert.strictEqual(getTerrain(grid, x, 0), 'forest');
      assert.strictEqual(getTerrain(grid, x, 4), 'forest');
    }
    for (let y = 0; y < 5; y++) {
      assert.strictEqual(getTerrain(grid, 0, y), 'forest');
      assert.strictEqual(getTerrain(grid, 4, y), 'forest');
    }
  });

  it('adds elevation layer and applies bias', () => {
    const grid = createGrid(10, 10);
    const spec = {
      seed: 1,
      terrain: {
        edges: {},
        features: [{ type: 'elevation', bias: 'north-high' }],
      },
    };
    terrain(grid, spec, stageRng(1, 'terrain'));
    assert.ok(grid.elevation);
    const northVal = getElevation(grid, 5, 0);
    const southVal = getElevation(grid, 5, 9);
    assert.ok(northVal > southVal, 'north-high: north should have higher elevation than south');
  });

  it('uses one stage RNG sample for noise seed', () => {
    const grid = createGrid(8, 8);
    const spec = { seed: 1, terrain: { edges: {} } };
    let calls = 0;
    const rng = () => {
      calls++;
      return 123456789;
    };
    terrain(grid, spec, rng);
    assert.strictEqual(calls, 1);
  });

  it('paints constrained edge from neighbourConstraints segments (M3b)', () => {
    const grid = createGrid(10, 8);
    const spec = {
      seed: 1,
      terrain: { edges: { north: { type: 'cliffs' } } },
      neighbourConstraints: {
        south: {
          segments: [
            { start: 0, end: 3, terrain: 'grass', elevation: 0.1 },
            { start: 4, end: 6, terrain: 'road', elevation: 0.2 },
            { start: 7, end: 9, terrain: 'grass', elevation: 0.1 },
          ],
        },
      },
    };
    terrain(grid, spec, stageRng(1, 'terrain'));
    for (let x = 0; x < 4; x++) assert.strictEqual(getTerrain(grid, x, 7), 'grass');
    for (let x = 4; x <= 6; x++) assert.strictEqual(getTerrain(grid, x, 7), 'road');
    for (let x = 7; x <= 9; x++) assert.strictEqual(getTerrain(grid, x, 7), 'grass');
    for (let x = 0; x < 10; x++) assert.strictEqual(getTerrain(grid, x, 0), 'cliffs');
  });

  it('handles width/height of 1 without NaN elevation values', () => {
    const grid = createGrid(1, 1);
    const spec = {
      seed: 7,
      terrain: { edges: {}, features: [{ type: 'elevation', bias: 'center-high' }] },
    };
    terrain(grid, spec, stageRng(7, 'terrain'));
    const e = getElevation(grid, 0, 0);
    assert.ok(Number.isFinite(e), 'elevation should be finite');
  });
});
