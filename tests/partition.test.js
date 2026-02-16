/**
 * Partition stage tests: quadrants and zone assignment.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createGrid, getCell, setTerrain } from '../src/grid.js';
import { partition } from '../src/partition.js';

function runPartition(width, height, zones) {
  const grid = createGrid(width, height);
  const rng = () => 0;
  partition(grid, { zones }, rng);
  return grid;
}

describe('partition', () => {
  it('assigns north zone to top third', () => {
    const grid = runPartition(9, 9, [{ id: 'n', position: 'north' }]);
    assert.strictEqual(getCell(grid, 4, 0), 'n');
    assert.strictEqual(getCell(grid, 4, 2), 'n');
    assert.strictEqual(getCell(grid, 4, 3), null); // below north third
  });

  it('assigns south zone to bottom third', () => {
    const grid = runPartition(9, 9, [{ id: 's', position: 'south' }]);
    assert.strictEqual(getCell(grid, 4, 6), 's');
    assert.strictEqual(getCell(grid, 4, 8), 's');
    assert.strictEqual(getCell(grid, 4, 5), null);
  });

  it('assigns east and west zones to right and left thirds', () => {
    const grid = runPartition(9, 9, [
      { id: 'e', position: 'east' },
      { id: 'w', position: 'west' },
    ]);
    assert.strictEqual(getCell(grid, 0, 4), 'w');
    assert.strictEqual(getCell(grid, 2, 4), 'w');
    assert.strictEqual(getCell(grid, 6, 4), 'e');
    assert.strictEqual(getCell(grid, 8, 4), 'e');
  });

  it('assigns center zone to middle rectangle', () => {
    const grid = runPartition(9, 9, [{ id: 'c', position: 'center' }]);
    assert.strictEqual(getCell(grid, 4, 4), 'c');
    assert.strictEqual(getCell(grid, 3, 3), 'c');
    assert.strictEqual(getCell(grid, 0, 4), null);
  });

  it('places multiple zones in correct quadrants', () => {
    const grid = runPartition(12, 12, [
      { id: 'N', position: 'north' },
      { id: 'S', position: 'south' },
      { id: 'E', position: 'east' },
      { id: 'W', position: 'west' },
      { id: 'C', position: 'center' },
    ]);
    assert.strictEqual(getCell(grid, 6, 1), 'N');
    assert.strictEqual(getCell(grid, 6, 10), 'S');
    assert.strictEqual(getCell(grid, 1, 6), 'W');
    assert.strictEqual(getCell(grid, 10, 6), 'E');
    assert.strictEqual(getCell(grid, 6, 6), 'C');
  });

  it('deterministically distributes cells when multiple zones share a position', () => {
    const grid = runPartition(9, 9, [
      { id: 'c1', position: 'center' },
      { id: 'c2', position: 'center' },
    ]);
    let c1 = 0;
    let c2 = 0;
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const v = getCell(grid, x, y);
        if (v === 'c1') c1++;
        if (v === 'c2') c2++;
      }
    }
    assert.ok(c1 > 0, 'c1 should receive cells');
    assert.ok(c2 > 0, 'c2 should receive cells');
    assert.ok(Math.abs(c1 - c2) <= 1, 'split should be roughly even');
  });

  it('throws when a zone ends up with zero assigned cells', () => {
    const grid = createGrid(6, 6);
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        setTerrain(grid, x, y, 'ocean');
      }
    }
    const rng = () => 0;
    assert.throws(
      () => partition(grid, { zones: [{ id: 'docks', position: 'west' }] }, rng),
      /zero assigned cells/
    );
  });
});
