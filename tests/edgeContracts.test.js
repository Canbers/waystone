/**
 * M3a edge contract export and segment validation tests.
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
import {
  exportEdgeContracts,
  getEdgeCells,
  cellsToSegments,
  validateSegmentCoverage,
  reconstructEdgeFromSegments,
  validateBoundaryContinuity,
} from '../src/edgeContracts.js';
import { createGrid, setTerrain, setTile, setCell, ensureElevationLayer } from '../src/grid.js';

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

describe('edge contract export', () => {
  it('exportEdgeContracts returns all four edges with segments', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    validateSpec(spec);
    const grid = runFullPipeline(spec);
    const contracts = exportEdgeContracts(grid, spec);
    assert.ok(contracts.north && Array.isArray(contracts.north.segments));
    assert.ok(contracts.south && Array.isArray(contracts.south.segments));
    assert.ok(contracts.east && Array.isArray(contracts.east.segments));
    assert.ok(contracts.west && Array.isArray(contracts.west.segments));
  });

  it('each edge segments cover full boundary (length matches grid)', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    const grid = runFullPipeline(spec);
    const contracts = exportEdgeContracts(grid, spec);
    const { width, height } = grid;
    const northSegs = contracts.north.segments;
    const southSegs = contracts.south.segments;
    const eastSegs = contracts.east.segments;
    const westSegs = contracts.west.segments;
    assert.strictEqual(northSegs[northSegs.length - 1].end, width - 1, 'north last segment ends at width-1');
    assert.strictEqual(southSegs[southSegs.length - 1].end, width - 1, 'south last segment ends at width-1');
    assert.strictEqual(eastSegs[eastSegs.length - 1].end, height - 1, 'east last segment ends at height-1');
    assert.strictEqual(westSegs[westSegs.length - 1].end, height - 1, 'west last segment ends at height-1');
    assert.strictEqual(northSegs[0].start, 0);
    assert.strictEqual(southSegs[0].start, 0);
    assert.strictEqual(eastSegs[0].start, 0);
    assert.strictEqual(westSegs[0].start, 0);
  });

  it('segments have terrain and elevation', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    const grid = runFullPipeline(spec);
    const contracts = exportEdgeContracts(grid, spec);
    for (const edge of ['north', 'south', 'east', 'west']) {
      const segments = contracts[edge].segments;
      assert.ok(segments.length >= 1);
      for (const seg of segments) {
        assert.ok(typeof seg.terrain === 'string');
        assert.ok(typeof seg.elevation === 'number');
        assert.ok(Number.isInteger(seg.start) && Number.isInteger(seg.end));
        assert.ok(seg.start <= seg.end);
      }
    }
  });

  it('segments with connection-type terrain include connection label', () => {
    const raw = readFileSync(resolve(process.cwd(), 'examples/port-city.json'), 'utf8');
    const spec = loadSpec(raw);
    const grid = runFullPipeline(spec);
    const contracts = exportEdgeContracts(grid, spec);
    for (const edge of ['north', 'south', 'east', 'west']) {
      for (const seg of contracts[edge].segments) {
        if (seg.connection) {
          assert.ok(typeof seg.connection.label === 'string', 'connection segment must have label string');
        }
      }
    }
  });
});

describe('segment validation', () => {
  it('validateSegmentCoverage accepts valid full coverage', () => {
    validateSegmentCoverage('north', [{ start: 0, end: 9 }], 10);
    validateSegmentCoverage('south', [{ start: 0, end: 4 }, { start: 5, end: 9 }], 10);
  });

  it('validateSegmentCoverage throws on gap', () => {
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 0, end: 3 }, { start: 5, end: 9 }], 10),
      /segment 1 starts at 5 but previous segment ends at 3/
    );
  });

  it('validateSegmentCoverage throws on overlap (next start before prev end+1)', () => {
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 0, end: 5 }, { start: 5, end: 9 }], 10),
      /segment 1 starts at 5 but previous segment ends at 5/
    );
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 0, end: 6 }, { start: 5, end: 9 }], 10),
      /segment 1 starts at 5 but previous segment ends at 6/
    );
  });

  it('validateSegmentCoverage throws when segments do not end at length-1', () => {
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 0, end: 8 }], 10),
      /segments end at index 8 but edge length is 10/
    );
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 0, end: 10 }], 10),
      /segments end at index 10 but edge length is 10/
    );
  });

  it('validateSegmentCoverage throws on empty segments for positive length', () => {
    assert.throws(
      () => validateSegmentCoverage('north', [], 5),
      /segments must be a non-empty array/
    );
  });

  it('validateSegmentCoverage throws on invalid start/end in segment', () => {
    assert.throws(
      () => validateSegmentCoverage('north', [{ start: 2, end: 1 }], 5),
      /invalid start\/end/
    );
  });
});

describe('getEdgeCells and cellsToSegments', () => {
  it('getEdgeCells returns correct length and indices for each edge', () => {
    const grid = createGrid(6, 4);
    ensureElevationLayer(grid);
    const north = getEdgeCells(grid, 'north');
    const south = getEdgeCells(grid, 'south');
    const east = getEdgeCells(grid, 'east');
    const west = getEdgeCells(grid, 'west');
    assert.strictEqual(north.length, 6);
    assert.strictEqual(south.length, 6);
    assert.strictEqual(east.length, 4);
    assert.strictEqual(west.length, 4);
    assert.strictEqual(north.cells[0].index, 0);
    assert.strictEqual(north.cells[5].index, 5);
    assert.strictEqual(east.cells[0].index, 0);
    assert.strictEqual(east.cells[3].index, 3);
  });

  it('cellsToSegments merges by terrain only (elevation can differ)', () => {
    const cells = [
      { index: 0, terrain: 'grass', elevation: 0.1, tile: null },
      { index: 1, terrain: 'grass', elevation: 0.2, tile: null },
      { index: 2, terrain: 'road', elevation: 0.3, tile: 'road' },
      { index: 3, terrain: 'grass', elevation: 0.4, tile: null },
    ];
    const segments = cellsToSegments(cells);
    assert.strictEqual(segments.length, 3);
    assert.strictEqual(segments[0].start, 0);
    assert.strictEqual(segments[0].end, 1);
    assert.strictEqual(segments[0].terrain, 'grass');
    assert.strictEqual(segments[0].elevation, 0.1);
    assert.ok(!segments[0].connection);
    assert.strictEqual(segments[1].start, 2);
    assert.strictEqual(segments[1].end, 2);
    assert.strictEqual(segments[1].terrain, 'road');
    assert.ok(segments[1].connection);
    assert.strictEqual(segments[1].connection.label, 'road');
    assert.strictEqual(segments[2].start, 3);
    assert.strictEqual(segments[2].end, 3);
  });
});

describe('connection point serialization', () => {
  it('segment with connection has label string', () => {
    const grid = createGrid(5, 5);
    ensureElevationLayer(grid);
    for (let x = 0; x < 5; x++) {
      setTerrain(grid, x, 0, 'grass');
      if (x === 2) setTile(grid, x, 0, 'path');
    }
    const { cells, length } = getEdgeCells(grid, 'north');
    const segments = cellsToSegments(cells);
    validateSegmentCoverage('north', segments, length);
    const connectionSeg = segments.find((s) => s.connection);
    assert.ok(connectionSeg);
    assert.strictEqual(connectionSeg.connection.label, 'path');
  });
});

describe('reconstructEdgeFromSegments (M3b)', () => {
  it('expands segments to per-index edge data', () => {
    const segments = [
      { start: 0, end: 2, terrain: 'grass', elevation: 0 },
      { start: 3, end: 3, terrain: 'road', elevation: 1, connection: { label: 'road' } },
      { start: 4, end: 5, terrain: 'grass', elevation: 0 },
    ];
    const edge = reconstructEdgeFromSegments('south', segments, 6);
    assert.strictEqual(edge.length, 6);
    assert.strictEqual(edge[0].terrain, 'grass');
    assert.strictEqual(edge[2].terrain, 'grass');
    assert.strictEqual(edge[3].terrain, 'road');
    assert.ok(edge[3].connection);
    assert.strictEqual(edge[5].terrain, 'grass');
  });

  it('throws when segment coverage invalid', () => {
    assert.throws(
      () => reconstructEdgeFromSegments('north', [{ start: 0, end: 4 }], 10),
      /segments end at index 4 but edge length is 10/
    );
  });
});

describe('validateBoundaryContinuity (M3b)', () => {
  it('passes when edge matches constraint', () => {
    const grid = createGrid(5, 5);
    ensureElevationLayer(grid);
    for (let x = 0; x < 5; x++) {
      setTerrain(grid, x, 4, 'grass');
    }
    const spec = {
      neighbourConstraints: {
        south: {
          segments: [{ start: 0, end: 4, terrain: 'grass', elevation: 0 }],
        },
      },
    };
    assert.doesNotThrow(() => validateBoundaryContinuity(grid, spec));
  });

  it('throws on terrain mismatch', () => {
    const grid = createGrid(5, 5);
    ensureElevationLayer(grid);
    for (let x = 0; x < 5; x++) {
      setTerrain(grid, x, 4, 'grass');
    }
    setTerrain(grid, 2, 4, 'ocean');
    const spec = {
      neighbourConstraints: {
        south: {
          segments: [{ start: 0, end: 4, terrain: 'grass', elevation: 0 }],
        },
      },
    };
    assert.throws(
      () => validateBoundaryContinuity(grid, spec),
      /Boundary continuity failed.*south.*index 2.*expected terrain "grass" but got "ocean"/
    );
  });

  it('throws when constraint requires connection but edge has non-matching terrain', () => {
    const grid = createGrid(5, 5);
    ensureElevationLayer(grid);
    for (let x = 0; x < 5; x++) {
      setTerrain(grid, x, 4, 'grass');
    }
    const spec = {
      neighbourConstraints: {
        south: {
          segments: [
            { start: 0, end: 1, terrain: 'grass', elevation: 0 },
            { start: 2, end: 2, terrain: 'road', elevation: 0, connection: { label: 'road' } },
            { start: 3, end: 4, terrain: 'grass', elevation: 0 },
          ],
        },
      },
    };
    assert.throws(
      () => validateBoundaryContinuity(grid, spec),
      /Boundary.*south.*index 2/
    );
  });

  it('no-ops when spec has no neighbourConstraints', () => {
    const grid = createGrid(5, 5);
    assert.doesNotThrow(() => validateBoundaryContinuity(grid, {}));
  });
});
