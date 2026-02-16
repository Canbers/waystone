/**
 * Pathfinding tests: A* and flood fill.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { astar, floodFill } from '../src/pathfind.js';

describe('astar', () => {
  it('returns path from start to end on empty grid', () => {
    const passable = () => true;
    const path = astar(10, 10, 0, 0, 9, 9, passable);
    assert.ok(path);
    assert.strictEqual(path[0][0], 0);
    assert.strictEqual(path[0][1], 0);
    assert.strictEqual(path[path.length - 1][0], 9);
    assert.strictEqual(path[path.length - 1][1], 9);
  });

  it('returns null when start or end is blocked', () => {
    const passable = (x, y) => (x !== 0 || y !== 0) && (x !== 9 || y !== 9);
    assert.strictEqual(astar(10, 10, 0, 0, 9, 9, passable), null);
  });

  it('returns single cell when start equals end', () => {
    const path = astar(10, 10, 5, 5, 5, 5, () => true);
    assert.deepStrictEqual(path, [[5, 5]]);
  });

  it('paths around a wall', () => {
    const passable = (x, y) => x !== 5 || (y < 2 || y > 7);
    const path = astar(10, 10, 2, 5, 8, 5, passable);
    assert.ok(path);
    assert.strictEqual(path[0][0], 2);
    assert.strictEqual(path[path.length - 1][0], 8);
  });

  it('returns an optimal-length path on empty grid', () => {
    const path = astar(20, 20, 1, 1, 10, 7, () => true);
    assert.ok(path);
    // Manhattan distance + start tile
    assert.strictEqual(path.length, Math.abs(10 - 1) + Math.abs(7 - 1) + 1);
  });
});

describe('floodFill', () => {
  it('returns only start when start is isolated', () => {
    const passable = (x, y) => x === 1 && y === 1;
    const reached = floodFill(5, 5, 1, 1, passable);
    assert.strictEqual(reached.size, 1);
    assert.ok(reached.has('1,1'));
  });

  it('fills all passable cells when all passable', () => {
    const reached = floodFill(4, 4, 0, 0, () => true);
    assert.strictEqual(reached.size, 16);
  });

  it('respects passable predicate', () => {
    const passable = (x, y) => x < 2 && y < 2;
    const reached = floodFill(5, 5, 0, 0, passable);
    assert.ok(reached.has('0,0'));
    assert.ok(reached.has('1,0'));
    assert.ok(reached.has('0,1'));
    assert.ok(!reached.has('2,0'));
    assert.strictEqual(reached.size, 4);
  });
});
