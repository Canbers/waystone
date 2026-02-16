/**
 * ASCII renderer tests.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createGrid, setCell, setTerrain } from '../src/grid.js';
import { renderAscii } from '../src/render-ascii.js';

describe('renderAscii', () => {
  it('renders grid with one zone as single letter', () => {
    const g = createGrid(3, 2);
    setCell(g, 0, 0, 'north');
    setCell(g, 1, 0, 'north');
    setCell(g, 0, 1, 'north');
    const out = renderAscii(g);
    assert.strictEqual(out, 'AA.\nA..');
  });

  it('renders empty cells as dot', () => {
    const g = createGrid(2, 2);
    const out = renderAscii(g);
    assert.strictEqual(out, '..\n..');
  });

  it('assigns distinct letters to distinct zones', () => {
    const g = createGrid(2, 1);
    setCell(g, 0, 0, 'alpha');
    setCell(g, 1, 0, 'beta');
    const out = renderAscii(g);
    assert.strictEqual(out, 'AB');
  });

  it('renders terrain over zone (e.g. ocean as ~)', () => {
    const g = createGrid(2, 2);
    setCell(g, 0, 0, 'docks');
    setCell(g, 1, 0, 'docks');
    setCell(g, 0, 1, 'docks');
    setCell(g, 1, 1, 'docks');
    setTerrain(g, 0, 0, 'ocean');
    setTerrain(g, 0, 1, 'ocean');
    const out = renderAscii(g);
    assert.ok(out.includes('~'), 'ocean cells render as ~');
    assert.strictEqual(out[0], '~');
    assert.strictEqual(out[3], '~');
  });

  it('renders landmark cells as #', () => {
    const g = createGrid(4, 4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) setCell(g, x, y, 'noble');
    g.landmarkFootprints = [{ name: 'Castle', zoneId: 'noble', x: 1, y: 1, width: 2, height: 2 }];
    const out = renderAscii(g);
    assert.ok(out.includes('##'));
    assert.ok(out.includes('A'));
  });
});
