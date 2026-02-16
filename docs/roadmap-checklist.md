# Roadmap checklist

Mirrors the roadmap in `worldgen-charter.md`. Check off items as they are completed. Update "Current focus" at the top when the milestone changes.

**Current focus:** Milestone 3.5 / 4

---

## Milestone 0: Skeleton ("Hello Grid") ✓

**Done when:** `node generate.js --spec examples/basic.json` prints a grid to the terminal showing distinct zones in the right quadrants.

- [x] Project structure: `src/`, `examples/`, `tests/`
- [x] Spec loader + validator (minimal fields only, actionable error messages)
- [x] Seeded RNG foundation (master seed + per-stage sub-RNG helper)
- [x] Grid data structure
- [x] Resolve stage (size hints → dimensions)
- [x] Partition stage (weighted quadrant — no Voronoi yet)
- [x] ASCII renderer (terminal output, one character per tile)
- [x] One example spec (`examples/basic.json`)

**Not in scope for M0:** Terrain, landmarks, fill, connections, neighbours, constraint log.

---

## Milestone 1: Terrain + Landmarks ✓

**Done when:** A port city spec produces a grid with ocean on the west edge, distinct zones, and a visibly large "castle" footprint in the north zone.

- [x] Terrain stage (edge painting, basic elevation via noise)
- [x] Landmark stage (rectangular footprint placement, size categories, zone assignment)
- [x] Terrain-aware partitioning (e.g. docks zone must touch water edge)
- [x] Elevation bias (north-high, center-high, etc.)
- [x] Spec validation for terrain + landmark fields (actionable error messages)

---

## Milestone 2: Fill + Connect ✓

**Done when:** Settlement spec produces valid coarse sketch then detailed map; A* pathfind from any walkable tile to any other.

- [x] Pass 1 feasibility sketch (coarse zone geometry, landmark envelopes, primary route skeleton)
- [x] Hard feasibility gate before detail fill
- [x] Fill stage with 3–4 basic strategies (dense-buildings, sparse-buildings, natural, open)
- [x] Connect stage split: sketch-connect (coarse) + detail-connect (final route refinement)
- [x] Connectivity validation (flood fill — all walkable reachable)
- [x] Building templates (small/medium/large rectangles with doors)
- [x] Constraint satisfaction log (soft only; hard constraint throws)

---

## Milestone 2.1: Reliability Hardening ✓

**Done when:** No silent skips for partition/connections/landmarks; core edge-case regressions covered by tests.

- [x] Deterministic split when multiple zones share one position/quadrant
- [x] Partition hard-fails when any zone receives zero cells (actionable error)
- [x] Connection realization is explicit (diagnostics + required/optional behavior)
- [x] Landmark placement has fallback and required/optional failure policy
- [x] Pathfinding heap + visited handling and terrain-noise call-order decoupling
- [x] Regression tests for tiny grids, impossible landmark/connection paths, and soft-fail modes

---

## Milestone 3a: Edge Contract Export ✓

**Done when:** `generate.js` output includes canonical sparse `edgeContracts` for all edges with valid segment coverage.

- [x] Edge contract export (sparse segment format: terrain boundaries + connection points)
- [x] Segment validation: per-edge segments cover full boundary with no gaps/overlaps
- [x] Output contract validation tests (including connection point serialization)

---

## Milestone 3b: Neighbour Constraint Ingest + Boundary Validation ✓

**Done when:** Generate area A, pass `edgeContracts.north` into area B as `neighbourConstraints.south`; boundary continuity checks pass or fail with actionable hard errors.

- [x] Neighbour constraint input (terrain-stage merge + full-edge reconstruction from segments)
- [x] Cross-boundary terrain continuity check (hard constraint; throws on mismatch)
- [x] Cross-boundary connection alignment check (hard constraint; throws on mismatch)
- [x] Retry/failure policy documented and enforced (max 3 attempts, then throw)

---

## Milestone 3.5: WFC Fill Spike (Optional, time-boxed)

**Done when:** WFC tested, quality/perf documented, keep/defer decision made.

- [ ] Time-boxed WFC implementation spike
- [ ] Side-by-side comparison with existing fill strategies
- [ ] Decision doc: adopt now / defer

---

## Milestone 4: Settlement Polish

**Done when:** Suite of settlement specs → valid, visually distinct maps; stable quality; actionable validation errors.

- [ ] Settlement-focused strategy improvements
- [ ] Better variation in route refinement (non-straight where appropriate)
- [ ] Full settlement spec validation coverage
- [ ] Constraint log quality pass

---

## Milestone 5: Exterior / Wilderness Scale

**Done when:** Wilderness specs → valid maps with terrain-first behavior and coherent path/landmark structure.

- [ ] Wilderness strategy profile(s)
- [ ] Terrain-heavy fill behaviors
- [ ] Scale-specific validation for exterior use cases

---

## Milestone 6: Interior / Dungeon Scale

**Done when:** Interior specs → valid maps with coherent room/corridor topology and landmark fit.

- [ ] Interior strategy profile(s)
- [ ] Corridor/door-centric connection behavior
- [ ] Optional interior layout passes inside larger footprints

---

## Milestone 7: Documentation + Publish

**Done when:** README/API docs complete, example gallery exists, npm package published.

- [ ] README and API documentation
- [ ] Example specs and ASCII output gallery
- [ ] npm package publication

---

## Milestone 8: Web Demo (Optional)

**Done when:** Live web page: paste JSON spec → see ASCII or simple canvas result.

- [ ] Browser bundle (ES module)
- [ ] Simple HTML demo page
- [ ] Canvas renderer (basic — colored rectangles per tile type)
- [ ] Shareable URL (spec in hash)
- [ ] Optional launch (GitHub pages/blog post)
