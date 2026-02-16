# Architecture

High-level layout and pipeline. Update this file when you add, move, or significantly change modules or directory structure.

---

## Directory layout

*(Update as structure is created.)*

```
Waystone/
├── AGENTS.md
├── worldgen-charter.md
├── package.json
├── generate.js           # CLI entry
├── src/                  # core engine
│   ├── spec.js           # Spec loader + validator (M0 + M1 + M2 connections)
│   ├── rng.js            # Mulberry32 + per-stage sub-RNG
│   ├── grid.js           # Grid (cells, terrain?, elevation?, landmarkFootprints?, tiles?, routeSkeleton?)
│   ├── resolve.js        # Resolve stage (size → dimensions)
│   ├── terrain.js        # Terrain stage (edges, elevation bias, noise)
│   ├── partition.js      # Partition stage (weighted quadrant; terrain-aware)
│   ├── landmarks.js      # Landmark stage (rectangular footprints in zones)
│   ├── pathfind.js       # A* and flood fill (routes + connectivity)
│   ├── connection-utils.js # connection key/required/hard-fail helpers
│   ├── sketchConnect.js  # Pass 1: primary route skeleton between zones
│   ├── feasibility.js    # Pass 1: hard gate (coarse connectivity)
│   ├── fill.js           # Pass 2: zone fill (strategies + building templates)
│   ├── connect.js        # Pass 2: refine routes to road/path tiles
│   ├── validate.js       # Pass 2: connectivity + connection realization + constraint log
│   ├── edgeContracts.js  # M3a: sparse edge contract export (segments + validation)
│   └── render-ascii.js   # ASCII (tiles → terrain → landmark → zone)
├── examples/
│   ├── basic.json
│   └── port-city.json    # M1: ocean west, cliffs north, castle + tavern
└── tests/                # node:test
```

---

## Pipeline (two-pass)

From the charter:

1. **Resolve** — Validate spec, resolve size, merge neighbour constraints.
2. **Pass 1: Feasibility sketch**
   - Terrain (coarse)
   - Partition (zone envelopes)
   - Landmarks (envelopes / reserved footprints)
   - SketchConnect (primary route skeleton)
   - Feasibility (fail fast if impossible)
3. **Pass 2: Detail realization**
   - Terrain (refine)
   - Fill (zone detail; respects landmark + route corridors)
   - Connect (refine routes)
4. **Validate** — Hard constraint check; soft constraint scores → output.

Each stage: pure function `(gridState, spec, rng) → gridState`. Stages receive a **per-stage sub-RNG** derived from the master seed (see `rng.js`).

---

## Key data structures

- **Spec:** Parsed JSON (zones, landmarks, connections, terrain, size, seed). See charter for schema.
- **Grid state:** `{ width, height, cells, terrain?, elevation?, landmarkFootprints?, landmarkDiagnostics?, tiles?, routeSkeleton?, connectionDiagnostics?, realizedConnections?, constraintsSatisfied?, edgeContracts? }` — `cells[y][x]` zone id; `tiles` semantic tile types (road, grass, building, door, etc.); `routeSkeleton` Pass 1 reservation; `connectionDiagnostics` tracks sketch/detail routing attempts; `realizedConnections` tracks successful detail routes; `constraintsSatisfied` soft-constraint log; `edgeContracts` M3a export (sparse segments per edge).
- **Edge contracts / neighbour constraints:** Sparse segment format per edge. Export (M3a): `exportEdgeContracts`. Ingest (M3b): `spec.neighbourConstraints.<edge>.segments` merged in terrain stage via `reconstructEdgeFromSegments` + paint; `validateBoundaryContinuity` after validate. Retry up to 3 attempts (seed, seed+1, seed+2) when neighbourConstraints present.

---

## Dependencies (target)

- RNG: Mulberry32, in-repo (~10 lines).
- Noise: simplex-noise (0–1 npm dep) or vendored.
- Pathfinding: A* in-repo (~100 lines).
- Partitioning: weighted quadrants first; Voronoi later if needed.
- Tests: `node:test` + `node:assert` only.

---

*Keep this file in sync with the codebase as the project grows.*
