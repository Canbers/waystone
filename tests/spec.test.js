/**
 * Spec loader and validator tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { loadSpec, validateSpec } from '../src/spec.js';

describe('loadSpec', () => {
  it('parses valid JSON', () => {
    const spec = loadSpec('{"seed":1,"size":{"width":10,"height":10},"zones":[{"id":"a"}]}');
    assert.strictEqual(spec.seed, 1);
    assert.strictEqual(spec.size.width, 10);
    assert.strictEqual(spec.zones[0].id, 'a');
  });

  it('throws on invalid JSON', () => {
    assert.throws(() => loadSpec('{ invalid }'), /Invalid JSON/);
  });
});

describe('validateSpec', () => {
  it('accepts minimal valid spec', () => {
    const spec = { seed: 42, size: { width: 20, height: 20 }, zones: [{ id: 'north', position: 'north' }] };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('rejects non-object', () => {
    assert.throws(() => validateSpec(null), /Spec must be a JSON object/);
    assert.throws(() => validateSpec(123), /Spec must be a JSON object/);
  });

  it('rejects missing or invalid seed', () => {
    assert.throws(() => validateSpec({ size: {}, zones: [] }), /"seed"/);
    assert.throws(() => validateSpec({ seed: 1.5, size: {}, zones: [] }), /integer/);
  });

  it('rejects invalid size', () => {
    assert.throws(() => validateSpec({ seed: 1, zones: [{ id: 'a' }] }), /"size"/);
    assert.throws(() => validateSpec({ seed: 1, size: { width: 0, height: 10 }, zones: [{ id: 'a' }] }), /width/);
    assert.throws(() => validateSpec({ seed: 1, size: { width: 10, height: -1 }, zones: [{ id: 'a' }] }), /height/);
  });

  it('rejects empty or invalid zones', () => {
    assert.throws(() => validateSpec({ seed: 1, size: { width: 10, height: 10 }, zones: [] }), /at least one/);
    assert.throws(() => validateSpec({ seed: 1, size: { width: 10, height: 10 }, zones: [{ id: '' }] }), /non-empty string/);
    assert.throws(() => validateSpec({ seed: 1, size: { width: 10, height: 10 }, zones: [{ id: 'a', position: 'invalid' }] }), /position/);
  });

  it('rejects duplicate zone ids', () => {
    const spec = { seed: 1, size: { width: 10, height: 10 }, zones: [{ id: 'a' }, { id: 'a' }] };
    assert.throws(() => validateSpec(spec), /duplicate zone id/);
  });

  it('accepts valid optional terrain', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      terrain: { edges: { west: { type: 'ocean' } }, features: [{ type: 'elevation', bias: 'north-high' }] },
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('rejects invalid terrain.edges key', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      terrain: { edges: { invalid: { type: 'grass' } } },
    };
    assert.throws(() => validateSpec(spec), /unknown edge/);
  });

  it('accepts valid optional landmarks', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'noble' }],
      landmarks: [{ name: 'Castle', zone: 'noble', size: 'large' }],
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('accepts landmark required flag when boolean', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'noble' }],
      landmarks: [{ name: 'Castle', zone: 'noble', size: 'large', required: false }],
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('rejects landmark with unknown zone', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'noble' }],
      landmarks: [{ name: 'Castle', zone: 'missing' }],
    };
    assert.throws(() => validateSpec(spec), /unknown zone/);
  });

  it('rejects invalid landmark size', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'noble' }],
      landmarks: [{ name: 'Castle', zone: 'noble', size: 'huge' }],
    };
    assert.throws(() => validateSpec(spec), /size.*small, medium, large/);
  });

  it('accepts valid optional connections', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }, { id: 'b' }],
      connections: [{ from: 'a', to: 'b', type: 'road' }],
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('rejects non-string connection type', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }, { id: 'b' }],
      connections: [{ from: 'a', to: 'b', type: 123 }],
    };
    assert.throws(() => validateSpec(spec), /connections\[0\]\.type/);
  });

  it('rejects non-boolean connection required flag', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }, { id: 'b' }],
      connections: [{ from: 'a', to: 'b', required: 'yes' }],
    };
    assert.throws(() => validateSpec(spec), /connections\[0\]\.required/);
  });

  it('accepts validation hard-fail flags', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }, { id: 'b' }],
      validation: { hardFailConnections: false, hardFailLandmarks: false },
      connections: [{ from: 'a', to: 'b' }],
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('accepts valid neighbourConstraints', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      neighbourConstraints: {
        south: {
          segments: [
            { start: 0, end: 4, terrain: 'grass', elevation: 0 },
            { start: 5, end: 9, terrain: 'road', elevation: 0, connection: { label: 'road' } },
          ],
        },
      },
    };
    assert.doesNotThrow(() => validateSpec(spec));
  });

  it('rejects neighbourConstraints with unknown edge', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      neighbourConstraints: { northwest: { segments: [{ start: 0, end: 9, terrain: 'grass' }] } },
    };
    assert.throws(() => validateSpec(spec), /unknown edge "northwest"/);
  });

  it('rejects neighbourConstraints with invalid segment', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      neighbourConstraints: {
        south: { segments: [{ start: 0, end: 9, terrain: '' }] },
      },
    };
    assert.throws(() => validateSpec(spec), /terrain.*non-empty string/);
  });

  it('rejects connection with unknown zone', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      connections: [{ from: 'a', to: 'b', type: 'road' }],
    };
    assert.throws(() => validateSpec(spec), /unknown zone "b"/);
  });

  it('rejects connection from and to same zone', () => {
    const spec = {
      seed: 1,
      size: { width: 10, height: 10 },
      zones: [{ id: 'a' }],
      connections: [{ from: 'a', to: 'a' }],
    };
    assert.throws(() => validateSpec(spec), /from and to must be different/);
  });
});
