#!/usr/bin/env node
/**
 * CLI: generate a grid from a spec file.
 * Usage: node generate.js --spec examples/basic.json
 * Two-pass pipeline (M2): Pass 1 feasibility sketch → Pass 2 detail fill + connect + validate.
 */

import { readFileSync } from 'fs';
import { resolve as pathResolve } from 'path';
import { loadSpec, validateSpec } from './src/spec.js';
import { stageRng } from './src/rng.js';
import { resolve as resolveStage } from './src/resolve.js';
import { terrain } from './src/terrain.js';
import { partition } from './src/partition.js';
import { landmarks } from './src/landmarks.js';
import { sketchConnect } from './src/sketchConnect.js';
import { feasibility } from './src/feasibility.js';
import { fill } from './src/fill.js';
import { connect } from './src/connect.js';
import { validate } from './src/validate.js';
import { exportEdgeContracts, validateBoundaryContinuity } from './src/edgeContracts.js';
import { renderAscii } from './src/render-ascii.js';

const MAX_NEIGHBOUR_RETRIES = 3;

/**
 * Run one full pipeline with the given spec. Returns grid after validate (no edgeContracts yet).
 * @param {object} spec - Validated spec (seed used for all stages).
 * @returns {{ grid: object, feasibilityFailed?: boolean, validationFailed?: boolean }}
 */
function runPipeline(spec) {
  let grid = resolveStage(null, spec, stageRng(spec.seed, 'resolve'));
  grid = terrain(grid, spec, stageRng(spec.seed, 'terrain'));
  grid = partition(grid, spec, stageRng(spec.seed, 'partition'));
  grid = landmarks(grid, spec, stageRng(spec.seed, 'landmarks'));
  grid = sketchConnect(grid, spec, stageRng(spec.seed, 'sketchConnect'));
  try {
    feasibility(grid, spec);
  } catch (e) {
    return { grid, feasibilityFailed: true, feasibilityError: e.message };
  }
  grid = fill(grid, spec, stageRng(spec.seed, 'fill'));
  grid = connect(grid, spec, stageRng(spec.seed, 'connect'));
  try {
    grid = validate(grid, spec);
  } catch (e) {
    return { grid, validationFailed: true, validationError: e.message };
  }
  return { grid };
}

function main() {
  const specPath = process.argv.find((a) => a === '--spec') && process.argv[process.argv.indexOf('--spec') + 1];
  if (!specPath) {
    console.error('Usage: node generate.js --spec <path-to-spec.json>');
    process.exit(1);
  }

  const absolutePath = pathResolve(process.cwd(), specPath);
  let raw;
  try {
    raw = readFileSync(absolutePath, 'utf8');
  } catch (e) {
    console.error(`Failed to read spec file: ${absolutePath}`);
    console.error(e.message);
    process.exit(1);
  }

  const spec = loadSpec(raw);
  try {
    validateSpec(spec);
  } catch (e) {
    console.error('Spec validation failed:', e.message);
    process.exit(1);
  }

  const hasNeighbourConstraints = spec.neighbourConstraints && Object.keys(spec.neighbourConstraints).length > 0;
  let grid;
  let lastBoundaryError;

  if (hasNeighbourConstraints) {
    for (let attempt = 1; attempt <= MAX_NEIGHBOUR_RETRIES; attempt++) {
      const specWithSeed = { ...spec, seed: spec.seed + (attempt - 1) };
      const result = runPipeline(specWithSeed);
      if (result.feasibilityFailed) {
        console.error(`Attempt ${attempt}/${MAX_NEIGHBOUR_RETRIES}: Feasibility failed: ${result.feasibilityError}`);
        process.exit(1);
      }
      if (result.validationFailed) {
        console.error(`Attempt ${attempt}/${MAX_NEIGHBOUR_RETRIES}: Validation failed: ${result.validationError}`);
        process.exit(1);
      }
      try {
        validateBoundaryContinuity(result.grid, specWithSeed);
        grid = result.grid;
        lastBoundaryError = null;
        break;
      } catch (e) {
        lastBoundaryError = e;
        if (attempt === MAX_NEIGHBOUR_RETRIES) {
          console.error(`Boundary continuity failed after ${MAX_NEIGHBOUR_RETRIES} attempts. Last error: ${e.message}`);
          process.exit(1);
        }
      }
    }
  } else {
    const result = runPipeline(spec);
    if (result.feasibilityFailed) {
      console.error('Feasibility failed:', result.feasibilityError);
      process.exit(1);
    }
    if (result.validationFailed) {
      console.error('Validation failed:', result.validationError);
      process.exit(1);
    }
    grid = result.grid;
  }

  grid.edgeContracts = exportEdgeContracts(grid, spec);

  console.log(renderAscii(grid));
  if (grid.constraintsSatisfied && grid.constraintsSatisfied.length > 0) {
    console.log('\nConstraints satisfied:');
    for (const c of grid.constraintsSatisfied) {
      console.log(`  ${c.type} ${c.subject}: ${c.constraint} → ${c.satisfied ? 'yes' : 'no'}${c.score != null ? ` (${(c.score * 100).toFixed(0)}%)` : ''}`);
    }
  }
  console.log('\nEdge contracts (sparse segments):');
  console.log(JSON.stringify(grid.edgeContracts, null, 2));
}

main();
