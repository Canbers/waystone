# Current state (session handoff)

**Last updated:** 2026-02-16 (Milestone 3b neighbour ingest + boundary validation completed)

---

## Current focus

- **Milestone:** 3b (Neighbour Constraint Ingest + Boundary Validation) **✓ Done**
- **Next:** Milestone 3.5 (WFC spike) or Milestone 4 (Settlement Polish)

---

## Last session / recent work

- Implemented reliability hardening pass across M0–M2 foundations:
  - **Partition:** deterministic round-robin split for multiple zones sharing one position/quadrant; hard fail when any zone gets zero cells.
  - **Connections:** removed silent skips in sketch/detail connect; added diagnostics, required/optional semantics (`required` defaults true), and hard-fail toggle (`validation.hardFailConnections`).
  - **Validation:** now checks required connection realization (not just global walkability) and logs connection realization in `constraintsSatisfied`.
  - **Landmarks:** added deterministic size fallback (`large → medium → small`), diagnostics, required/optional semantics (`required` defaults true), and hard-fail toggle (`validation.hardFailLandmarks`).
  - **Pathfinding:** replaced per-iteration `open.sort()` with heap-based A* and closed-set handling.
  - **Terrain determinism:** noise now uses one stage-local seed sample and coordinate hashing (decoupled from traversal call order).
  - **Spec validation:** added checks for `connections[].type`, `connections[].required`, `landmarks[].required`, and `validation.hardFail*` flags.
- Roadmap updated:
  - Added **Milestone 2.1: Reliability Hardening** (completed).
  - Split previous Milestone 3 into **3a (export)** and **3b (ingest + boundary validation)** with explicit criteria.
- Test suite expanded from 57 to 70 tests (M2.1), then to 83 with M3a edge contract tests.

- **Milestone 3a (Edge Contract Export):** Implemented `src/edgeContracts.js`: `getEdgeCells`, `cellsToSegments`, `validateSegmentCoverage`, `exportEdgeContracts`. Generate.js attaches `grid.edgeContracts` after validate and prints them. Segments are sparse (terrain + elevation runs; connection-type tiles get `connection: { label }`). Full coverage validation throws on gaps/overlaps. Tests in `tests/edgeContracts.test.js` (export, validation, connection serialization).

- **Milestone 3b (Neighbour Ingest + Boundary Validation):** Terrain stage merges `spec.neighbourConstraints`: for any edge with constraint segments, `reconstructEdgeFromSegments` builds per-index data and `paintEdgeFromReconstructed` paints terrain + elevation (overriding spec.terrain.edges for that edge). After validate, `validateBoundaryContinuity` checks constrained edges: terrain must match (tile ?? terrain vs constraint), and connection segments must have connection-type tiles; throws with actionable message. Generate.js: when `neighbourConstraints` present, runs pipeline up to 3 times (seed, seed+1, seed+2) until boundary passes or throws. Spec validation added for `neighbourConstraints` (edge keys, segments start/end/terrain). Example `examples/area-b-south-constraint.json`. Tests: reconstructEdgeFromSegments, validateBoundaryContinuity (pass/fail), terrain paints from constraint, spec validation.

---

## Open questions / blockers

- None currently.

---

## Next steps (1–3 concrete items)

1. Milestone 3.5: optional WFC fill spike (time-boxed) or skip to M4.
2. Milestone 4: settlement polish (strategy improvements, route variation, full spec validation, constraint log quality).
