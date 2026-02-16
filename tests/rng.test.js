/**
 * RNG tests: determinism and stage isolation.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { mulberry32, stageRng, toFloat } from '../src/rng.js';

describe('mulberry32', () => {
  it('returns deterministic sequence for same seed', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 10; i++) {
      assert.strictEqual(a(), b());
    }
  });

  it('returns different sequence for different seed', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    assert.notStrictEqual(a(), b());
  });
});

describe('stageRng', () => {
  it('different stage names give different streams', () => {
    const r1 = stageRng(999, 'resolve');
    const r2 = stageRng(999, 'partition');
    assert.notStrictEqual(r1(), r2());
  });

  it('same stage name and seed give same stream', () => {
    const a = stageRng(999, 'partition');
    const b = stageRng(999, 'partition');
    for (let i = 0; i < 5; i++) assert.strictEqual(a(), b());
  });
});

describe('toFloat', () => {
  it('returns value in [0, 1)', () => {
    const r = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const f = toFloat(r());
      assert.ok(f >= 0 && f < 1);
    }
  });
});
