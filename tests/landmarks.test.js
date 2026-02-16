/**
 * Landmark stage tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createGrid, setCell, getCell } from '../src/grid.js';
import { partition } from '../src/partition.js';
import { landmarks } from '../src/landmarks.js';
import { isInLandmark } from '../src/grid.js';
import { stageRng } from '../src/rng.js';

function minimalSpec(zones, landmarkList) {
  return {
    seed: 42,
    size: { width: 30, height: 20 },
    zones: zones || [{ id: 'noble', position: 'north' }, { id: 'center', position: 'center' }],
    landmarks: landmarkList,
  };
}

describe('landmarks stage', () => {
  it('no-ops when spec has no landmarks', () => {
    const grid = createGrid(10, 10);
    const spec = minimalSpec([{ id: 'a', position: 'center' }], []);
    const out = landmarks(grid, spec, stageRng(spec.seed, 'landmarks'));
    assert.strictEqual(out.landmarkFootprints?.length ?? 0, 0);
  });

  it('places a landmark footprint inside its zone', () => {
    const spec = minimalSpec(
      [{ id: 'noble', position: 'north' }, { id: 'center', position: 'center' }],
      [{ name: 'Castle', zone: 'noble', size: 'large' }]
    );
    const grid = createGrid(spec.size.width, spec.size.height);
    const partGrid = partition(grid, spec, stageRng(spec.seed, 'partition'));
    const out = landmarks(partGrid, spec, stageRng(spec.seed, 'landmarks'));
    assert.ok(Array.isArray(out.landmarkFootprints));
    assert.ok(out.landmarkFootprints.length >= 1);
    const fp = out.landmarkFootprints[0];
    assert.strictEqual(fp.name, 'Castle');
    assert.strictEqual(fp.zoneId, 'noble');
    assert.ok(fp.width >= 1 && fp.height >= 1);
    assert.ok(fp.x >= 0 && fp.y >= 0);
    assert.ok(fp.x + fp.width <= spec.size.width && fp.y + fp.height <= spec.size.height);
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dx = 0; dx < fp.width; dx++) {
        assert.strictEqual(getCell(out, fp.x + dx, fp.y + dy), 'noble');
      }
    }
  });

  it('cells inside footprint are detected by isInLandmark', () => {
    const spec = minimalSpec(
      [{ id: 'noble', position: 'north' }],
      [{ name: 'Tower', zone: 'noble', size: 'small' }]
    );
    const grid = createGrid(spec.size.width, spec.size.height);
    partition(grid, spec, stageRng(spec.seed, 'partition'));
    landmarks(grid, spec, stageRng(spec.seed, 'landmarks'));
    assert.ok(grid.landmarkFootprints.length >= 1);
    const fp = grid.landmarkFootprints[0];
    assert.strictEqual(isInLandmark(grid, fp.x, fp.y), true);
    assert.strictEqual(isInLandmark(grid, fp.x + fp.width - 1, fp.y + fp.height - 1), true);
    assert.strictEqual(isInLandmark(grid, fp.x + fp.width, fp.y), false);
  });

  it('throws when a required landmark cannot be placed', () => {
    const grid = createGrid(4, 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) setCell(grid, x, y, null);
    }
    setCell(grid, 1, 1, 'tiny');
    const spec = {
      seed: 5,
      size: { width: 4, height: 4 },
      zones: [{ id: 'tiny', position: 'center' }],
      landmarks: [{ name: 'Big Keep', zone: 'tiny', size: 'large', required: true }],
    };
    assert.throws(
      () => landmarks(grid, spec, stageRng(spec.seed, 'landmarks')),
      /required landmark "Big Keep" could not be placed/
    );
  });

  it('records diagnostic and continues for optional unplaceable landmark', () => {
    const grid = createGrid(4, 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) setCell(grid, x, y, null);
    }
    setCell(grid, 1, 1, 'tiny');
    const spec = {
      seed: 5,
      size: { width: 4, height: 4 },
      zones: [{ id: 'tiny', position: 'center' }],
      validation: { hardFailLandmarks: false },
      landmarks: [{ name: 'Optional Keep', zone: 'tiny', size: 'large', required: false }],
    };
    landmarks(grid, spec, stageRng(spec.seed, 'landmarks'));
    assert.strictEqual(grid.landmarkFootprints.length, 0);
    assert.ok(Array.isArray(grid.landmarkDiagnostics));
    assert.strictEqual(grid.landmarkDiagnostics[0].success, false);
  });
});
