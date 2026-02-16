/**
 * M2 pipeline tests: two-pass generation, connectivity, constraint log.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { loadSpec, validateSpec } from '../src/spec.js';
import { stageRng } from '../src/rng.js';
import { resolve as resolveStage } from '../src/resolve.js';
import { terrain } from '../src/terrain.js';
import { partition } from '../src/partition.js';
import { landmarks } from '../src/landmarks.js';
import { sketchConnect } from '../src/sketchConnect.js';
import { feasibility } from '../src/feasibility.js';
import { fill } from '../src/fill.js';
import { connect } from '../src/connect.js';
import { validate } from '../src/validate.js';
import { floodFill } from '../src/pathfind.js';
import { createGrid, getTile, isWalkableTileType, setCell, setTerrain, setTile } from '../src/grid.js';

function runFullPipeline(spec) {
  let grid = resolveStage(null, spec, stageRng(spec.seed, 'resolve'));
  grid = terrain(grid, spec, stageRng(spec.seed, 'terrain'));
  grid = partition(grid, spec, stageRng(spec.seed, 'partition'));
  grid = landmarks(grid, spec, stageRng(spec.seed, 'landmarks'));
  grid = sketchConnect(grid, spec, stageRng(spec.seed, 'sketchConnect'));
  feasibility(grid, spec);
  grid = fill(grid, spec, stageRng(spec.seed, 'fill'));
  grid = connect(grid, spec, stageRng(spec.seed, 'connect'));
  return validate(grid, spec);
}

describe('M2 pipeline', () => {
  it('port-city spec produces valid grid with tiles and constraint log', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    validateSpec(spec);
    const grid = runFullPipeline(spec);
    assert.ok(grid.tiles);
    assert.ok(Array.isArray(grid.constraintsSatisfied));
    assert.ok(grid.constraintsSatisfied.length > 0);
  });

  it('all walkable tiles are reachable (connectivity)', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    const grid = runFullPipeline(spec);
    const passable = (x, y) => {
      if (x < 0 || x >= grid.width || y < 0 || y >= grid.height) return false;
      const t = getTile(grid, x, y);
      if (t != null) return isWalkableTileType(t);
      return true;
    };
    let start = null;
    for (let y = 0; y < grid.height && !start; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (passable(x, y)) {
          start = [x, y];
          break;
        }
      }
    }
    assert.ok(start);
    const reached = floodFill(grid.width, grid.height, start[0], start[1], passable);
    let walkableCount = 0;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (passable(x, y)) walkableCount++;
      }
    }
    assert.strictEqual(reached.size, walkableCount, 'every walkable tile must be reachable');
  });

  it('basic spec (no connections) still produces tiles and passes validate', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/basic.json'), 'utf8');
    const spec = loadSpec(raw);
    validateSpec(spec);
    const grid = runFullPipeline(spec);
    assert.ok(grid.tiles);
    assert.ok(Array.isArray(grid.constraintsSatisfied));
  });

  it('sketchConnect hard-fails when a required connection is impossible', () => {
    const grid = createGrid(7, 3);
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 7; x++) {
        setCell(grid, x, y, x < 3 ? 'a' : 'b');
      }
      setTerrain(grid, 3, y, 'cliffs');
    }
    const spec = {
      connections: [{ from: 'a', to: 'b' }],
      validation: { hardFailConnections: true },
    };
    assert.throws(() => sketchConnect(grid, spec, () => 0), /required connection failed/);
  });

  it('validate soft-logs missing connection when hard-fail is disabled', () => {
    const grid = createGrid(4, 2);
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) {
        setCell(grid, x, y, x < 2 ? 'a' : 'b');
      }
    }
    // Zone b has no passable anchors, so connection cannot be realized.
    setTile(grid, 2, 0, 'building');
    setTile(grid, 3, 0, 'building');
    setTile(grid, 2, 1, 'building');
    setTile(grid, 3, 1, 'building');

    const spec = {
      zones: [{ id: 'a' }, { id: 'b' }],
      connections: [{ from: 'a', to: 'b' }],
      validation: { hardFailConnections: false },
    };
    connect(grid, spec, () => 0);
    const out = validate(grid, spec);
    const entry = out.constraintsSatisfied.find((c) => c.type === 'connection-realization');
    assert.ok(entry, 'connection realization should be reported');
    assert.strictEqual(entry.satisfied, false);
  });
});
