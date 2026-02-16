# Project Charter: Constrained Spatial Layout Engine

**Status:** Draft v2 — February 16, 2026
**Author:** Ryan + AI coding agent
**Codename:** Waystone

---

## What This Is

A standalone, open-source JavaScript library that takes a **semantic description** of a place (a town, a dungeon, a forest, a castle interior) and produces a **navigable 2D tilemap** with structured metadata.

**Input:** A JSON spec describing zones, landmarks, connections, and terrain — using relationships and constraints, not coordinates.

**Output:** A 2D tile grid + metadata (zone boundaries, building footprints, entry points, edge contracts for neighbouring generation, constraint satisfaction log).

The engine bridges semantic intent and spatial reality: an upstream system (an AI, a game designer, a level editor) describes *what should exist*, and the engine determines *where it goes* spatially.

## What This Is Not

- **Not a renderer.** Output is data. Rendering is the consumer's problem.
- **Not a game.** No game loop, no player, no input handling.
- **Not an AI tool.** The engine has no LLM dependency. It takes JSON in and produces JSON + grid out. An AI can generate the input spec, but the engine doesn't know or care.
- **Not a tile art tool.** Output uses semantic tile types ("stone_wall", "water", "road"), not sprite IDs. The consumer maps tile types to their own art.
- **Not a character generator.** NPCs are not created as part of the world map.
- **Not a world simulator.** It generates static spatial layouts. It doesn't simulate weather, economies, or NPC behavior.
- **Not a map editor.** It's a generation library, not a GUI tool. (A GUI could be built on top of it, but that's a separate project.)

## Why This Matters

### The Problem
Every game that wants AI-generated or designer-described worlds hits the same wall: **semantic intent doesn't automatically become spatial reality.** An AI can describe "a port city with docks to the west and a castle on the northern hill" but turning that into a playable map is entirely manual or entirely random.

### The Solution
A **constraint satisfaction engine** that bridges the gap. Describe what you want in terms of relationships and properties. Get a valid, navigable, deterministic spatial layout that satisfies those constraints.

### Why We're Building It
When attempting to build an AI-powered tabletop RPG browser game, the biggest flaw was not having a "grounded reality" that both the player and the AI Game Master could operate from. The first approach had AI generating world structure (slow, unreliable, hard to ground). The Waystone project enables AI-as-creative-director + procedural-as-builder:

Previous state → with Waystone:
- **10+ minute world generation** → instant (sub-second)
- **AI generating invalid spatial data** → code handles all spatial logic
- **Player/AI grounding mismatch** → both reference the same code-generated grid
- **Fragile enum sanitization** → spatial relationships are code, not AI text

But the tool is deliberately standalone. Any game, any engine, any project that needs "description in, map out" can use it.

---

## Core Principles

### 1. Semantic Intent, Spatial Realization
The spec describes *what* and *where-ish*. The engine decides *where exactly*. "Castle in the north on high ground" is a constraint. The engine finds coordinates that satisfy it.

### 2. Constraints, Not Coordinates
Input uses relationships: "near", "far from", "adjacent to", "on the edge", cardinal directions. Never pixel coordinates. Many valid solutions exist for any spec — the seed picks one.

### 3. Scale-Agnostic
The same pipeline works at every zoom level:
- **World map:** zones = territories, landmarks = cities, connections = trade routes
- **Region:** zones = biomes, landmarks = settlements, connections = roads
- **Settlement:** zones = districts, landmarks = buildings, connections = streets
- **Interior:** zones = rooms, landmarks = furniture/features, connections = doors

Same abstraction, different fill strategies.

### 4. Deterministic
Same spec + same seed = same output. Always. The engine derives **per-stage sub-RNG streams** from the master seed (e.g., Resolve RNG, Terrain RNG, Partition RNG, etc.) rather than threading one global RNG through the entire pipeline. This keeps results reproducible while reducing cross-stage RNG coupling when internals evolve.

### 5. Tiered Validity Guarantee
The engine distinguishes between hard and soft constraints:

- **Hard constraints** (connectivity, non-overlapping zones, edge contract alignment): Must be satisfied. If the engine cannot satisfy them after N attempts, it throws an error with a detailed message identifying which constraint failed and why. Consumers can rely on: if they receive output, all hard constraints are met.
- **Soft constraints** (positional hints like "castle in the north", landmark relationships like "nearTo"): Best-effort. The engine always produces output, even if some soft constraints are partially missed. The `constraintsSatisfied` log in the output documents every soft constraint and its satisfaction status.

### 6. Always-Present Constraint Log
Every successful generation includes a `constraintsSatisfied` array in the output. This is not optional. Each entry records the constraint, whether it was satisfied, and a satisfaction score if partially met. Consumers use this to decide whether to accept the result or try a different seed. This replaces the previous concept of "warnings on degraded results only" — the log is always present and always complete.

### 7. Data Out, Not Pixels
Output is a tile grid (2D array of tile type strings) + structured metadata (zone boundaries, building footprints, edge contracts, constraint satisfaction log). The engine has zero rendering dependencies.

### 8. Coarse-to-Fine Generation
Generation follows a sketch-then-detail model: first establish rough spatial intent (zones, landmark envelopes, and primary routes), then commit fine-grained tiles and local decoration. Like an artist blocking out shapes before rendering detail, this reduces late-stage contradictions and makes failures easier to diagnose.

### 9. Pluggable Strategies
Zone fill behavior, building templates, terrain features, and connection styles are all pluggable. The engine provides the pipeline and constraint satisfaction. Content authors provide the strategies. Ship with sensible defaults, allow full override.

### 10. Neighbourly Generation
Areas don't exist in isolation. When generating area B adjacent to existing area A:
- A's edge becomes B's constraint (terrain continuity, road/path alignment, elevation matching)
- Edge contracts are part of the output — every generated area publishes what its edges look like
- The engine guarantees cross-boundary consistency without needing to regenerate A

### 11. Fully Decoupled
Waystone is agnostic to all consumers. It has no knowledge of Dragons, no assumptions about rendering pipelines, and no game-specific logic baked in. Any downstream system — Dragons or otherwise — adapts to Waystone's API, not the other way around. The output format is designed to be generally useful, not purpose-built for any one consumer.

---

## The Spec Format

### Universal Structure

```json
{
  "seed": 48291,
  "size": { "width": 60, "height": 60 },
  "scale": "local-settlement",

  "terrain": {
    "edges": {
      "north": { "type": "cliffs", "elevation": "high" },
      "west": { "type": "ocean" },
      "south": { "type": "road", "connects": true },
      "east": { "type": "forest" }
    },
    "features": [
      { "type": "river", "flow": "east-to-west", "width": "narrow" },
      { "type": "elevation", "bias": "north-high" }
    ]
  },

  "zones": [
    {
      "id": "docks",
      "position": "west",
      "density": "high",
      "type": "commercial",
      "adjacentTo": ["market"]
    },
    {
      "id": "market",
      "position": "center",
      "density": "high",
      "type": "commercial"
    },
    {
      "id": "slums",
      "position": "south",
      "density": "high",
      "type": "residential",
      "farFrom": ["noble"]
    },
    {
      "id": "noble",
      "position": "north",
      "density": "low",
      "type": "residential-wealthy"
    }
  ],

  "landmarks": [
    {
      "name": "Castle Ashworth",
      "zone": "noble",
      "size": "large",
      "type": "fortification",
      "elevation": "highest"
    },
    {
      "name": "The Rusty Anchor",
      "zone": "docks",
      "size": "small",
      "type": "tavern"
    },
    {
      "name": "Cathedral of the Drowned God",
      "zone": "noble",
      "size": "medium",
      "type": "temple",
      "nearTo": "Castle Ashworth"
    }
  ],

  "connections": [
    { "from": "docks", "to": "market", "type": "road" },
    { "from": "noble", "to": "market", "type": "road-wide" },
    { "from": "slums", "to": "market", "type": "alley" }
  ],

  "neighbourConstraints": {
    "south": {
      "segments": [
        { "start": 0, "end": 11, "terrain": "grass", "elevation": 2 },
        { "start": 12, "end": 12, "terrain": "road", "elevation": 2, "connection": { "label": "South Trade Road" } },
        { "start": 13, "end": 59, "terrain": "grass", "elevation": 1 }
      ]
    }
  }
}
```

`scale` is an optional **strategy profile label**, not a hardcoded game taxonomy. It may use built-in presets (like settlement/interior/wilderness) or consumer-defined labels. If omitted, generation defaults to the project's baseline profile.

`zones[].position` is optional. If omitted, the zone is free to be placed anywhere that satisfies hard constraints.

### Neighbour Edge Contracts (Output)

Edge contracts use a **sparse segment format**: only terrain-change boundaries and connection points are listed, not one entry per tile. The engine reconstructs full tile-resolution edge data from segments when needed for neighbour generation.

### Edge Authoring Balance (Input vs Output)

For initial generation ergonomics, input terrain edges may be authored in either:
- **Simple edge mode** (one descriptor for the whole edge), or
- **Segment mode** (explicit sparse segments for parts of an edge).

Internally, both forms are canonicalized into the same sparse segment representation. Output always publishes canonical segment contracts. This keeps first-pass authoring lightweight while preserving strict neighbour continuity for subsequent generations.

```json
{
  "edgeContracts": {
    "north": {
      "segments": [
        { "start": 0, "end": 29, "terrain": "cliffs", "elevation": 5 },
        { "start": 30, "end": 30, "terrain": "road", "elevation": 3, "connection": { "label": "North Gate Road" } },
        { "start": 31, "end": 59, "terrain": "grass", "elevation": 3 }
      ]
    },
    "south": { "segments": [ "..." ] },
    "east":  { "segments": [ "..." ] },
    "west":  { "segments": [ "..." ] }
  }
}
```

When generating a new area to the north, pass the current area's `edgeContracts.north` as the new area's `neighbourConstraints.south`. The engine reconstructs the full edge from segments and guarantees continuity.

### Constraint Satisfaction Log (Output)

Every generation includes a `constraintsSatisfied` array. Hard constraints are never listed here — if they failed, the engine threw. Only soft constraints appear.

```json
{
  "constraintsSatisfied": [
    {
      "type": "zone-position",
      "subject": "noble",
      "constraint": "position: north",
      "satisfied": true,
      "score": 1.0
    },
    {
      "type": "landmark-relationship",
      "subject": "Cathedral of the Drowned God",
      "constraint": "nearTo: Castle Ashworth",
      "satisfied": true,
      "score": 0.87,
      "note": "Placed within 4 tiles; target was 2 tiles."
    },
    {
      "type": "zone-separation",
      "subject": "slums",
      "constraint": "farFrom: noble",
      "satisfied": false,
      "score": 0.41,
      "note": "Terrain constraints limited slums placement. Try a different seed."
    }
  ]
}
```

---

## The Pipeline

```
Input Spec
    │
    ▼
┌─────────┐
│ Resolve  │  Validate spec, resolve size hints, merge neighbour constraints
└────┬─────┘
     │
     ▼
┌───────────────────────────────────────────────┐
│ Pass 1: Feasibility Sketch                    │
└────┬──────────────────────────────────────────┘
     │
     ▼
┌─────────┐
│ Terrain  │  Coarse terrain constraints (edges, elevation bias, major blockers)
└────┬─────┘
     │
     ▼
┌──────────┐
│ Partition │  Zone envelopes + adjacency intent (coarse geometry)
└────┬──────┘
     │
     ▼
┌───────────┐
│ Landmarks  │  Landmark envelopes / reserved footprints
└────┬───────┘
     │
     ▼
┌──────────┐
│ SketchConnect │  Primary route skeleton between zones/landmarks
└────┬──────┘
     │
     ▼
┌──────────┐
│ Feasibility │  Fail fast if coarse fit/connectivity is impossible
└────┬──────┘  (hard gate before detail work)
     │
     ▼
┌───────────────────────────────────────────────┐
│ Pass 2: Detail Realization                    │
└────┬──────────────────────────────────────────┘
     │
     ▼
┌─────────┐
│ Terrain  │  Refine terrain tiles/features within sketch constraints
└────┬─────┘
     │
     ▼
┌──────────┐
│ Fill      │  Zone detail fill, respecting reserved landmark + route corridors
└────┬──────┘
     │
     ▼
┌──────────┐
│ Connect   │  Refine routes into final roads/corridors (non-linear where desired)
└────┬──────┘
     │
     ▼
┌──────────┐
│ Validate  │  Hard constraint check (connectivity, overlaps, edge alignment)
└────┬──────┘  Throws on failure after max N retry attempts.
     │         Soft constraint scores are computed and added to output.
     ▼
Output (Grid + Metadata + Edge Contracts + Constraint Log)
```

Each pipeline stage is a pure function: `(gridState, spec, rng) → gridState`. Independently testable. Independently replaceable.

**RNG Note:** A master seed creates deterministic per-stage Mulberry32 sub-RNG streams. Stage logic changes can still alter outputs for that stage, but downstream stages no longer depend on upstream random-call counts.

---

## Potential Pitfalls & How to Avoid Them

### 1. The Spec Perfectionism Trap
**Risk:** Spending weeks designing the perfect JSON schema before generating a single tile.
**Mitigation:** The spec format is a living document. Start with the minimum fields needed for v0.1 (size, zones, landmarks). Add fields when a real generation need demands them, not speculatively.

### 2. The Strategy Rabbit Hole
**Risk:** Building 20 zone fill strategies before the pipeline works end-to-end.
**Mitigation:** v0.1 has ONE fill strategy: "place rectangular buildings with doors." Every zone fills the same way. Only expand strategy count after the two-pass pipeline is stable and producing usable maps. The pipeline is the product, not the strategies.

### 3. The Algorithm Tourism Trap
**Risk:** Evaluating algorithms instead of generating maps.
**Mitigation:** Pick the simplest approach that works. Weighted quadrant partitioning before Voronoi. Sketch-connect and route refinement before algorithm-heavy alternatives. WFC, if explored, is a separate, explicitly time-boxed milestone and must not block core delivery.

### 4. The Multi-Scale Trap
**Risk:** Trying to make world/region/settlement/interior all work simultaneously from day one.
**Mitigation:** v0.1 is settlement-scale ONLY. Prove the pipeline at one scale. Generalize when it works.

### 5. The Rendering Seduction
**Risk:** "Let me just add a quick canvas visualizer" → three weeks building a map editor.
**Mitigation:** v0.1 through Milestone 7 outputs ASCII to the terminal. A web demo is a separate milestone, explicitly scoped and time-boxed.

### 6. Constraint Satisfaction Complexity
**Risk:** General constraint satisfaction is NP-hard. Complex specs with many interacting constraints could make the engine hang or produce garbage.
**Mitigation:** Keep constraints simple and local. Zone positions are optional hints, not exact requirements. Feasibility is checked at coarse pass first; detail pass runs only after coarse fit succeeds. Add a hard iteration limit — if hard constraints can't be satisfied in N attempts, throw with a clear error. Soft constraint misses are recorded in the constraint log, not treated as failures.

### 7. The Neighbour Coupling Trap
**Risk:** Neighbour constraints create cascading requirements as the world grows.
**Mitigation:** Edge contracts are THIN and use the sparse segment format. They describe only what's at the boundary. Area C knows about B's edge but nothing about A. Local coupling only.

### 8. The Scope Creep Pattern (The Real One)
**Risk:** Build → hit friction → add feature → build → hit friction → add feature.
**Mitigation:** Each milestone has a DONE condition defined before work starts. When a milestone is done, PLAY WITH IT. Generate 20 maps. Look at them. Write down what's wrong. Prioritize. Then start the next milestone. Do not start the next milestone from inside the current one.

### 9. Spec Validation Debt
**Risk:** Deferring validation quality means cryptic errors during generation rather than clear errors at input time.
**Mitigation:** Spec validation with actionable error messages is built incrementally alongside each milestone — not bolted on at Milestone 4. Each new spec field introduced at a milestone gets a validator at the same milestone. Good errors are part of the definition of done, not a polish pass.

### 10. The Builder API Temptation
**Risk:** Prematurely building a fluent JS builder API alongside the JSON spec format, before knowing what the real human authoring pain points are.
**Mitigation:** v1 is JSON only. The builder API is explicitly deferred until post-v1, and only if adoption demonstrates a clear need. The JSON format must be human-writable on its own — if it isn't, that's a spec design problem to fix, not a reason to add an API layer.

---

## Technology Decisions

### Language: JavaScript (ES Modules)
- Runs in Node.js and browsers
- Ryan's primary language
- Largest potential open-source audience
- No build step required for Node.js usage

### Dependencies: Near-Zero

| Algorithm | Approach | Size |
|---|---|---|
| Seedable RNG | Mulberry32 (copy-paste, ~10 lines) | 0 deps |
| Noise | simplex-noise npm package (~2KB) OR vendor | 0-1 deps |
| Pathfinding | A* implementation (~100 lines) | 0 deps |
| Spatial Partitioning | Weighted quadrants (v0.1), Voronoi via Delaunator (later) | 0 deps initially |
| WFC Fill | Custom implementation (~200 lines), optional time-boxed Milestone 3.5 spike | 0 deps |

**Target: 0-1 external npm dependencies for v1.0.**

### No TypeScript (Initially)
Plain JavaScript with JSDoc type annotations. Lower barrier to contribution, no build step, simpler project structure. TypeScript conversion is a future milestone if the project gains traction.

### Testing: Node.js Built-in Test Runner
`node:test` + `node:assert`. Zero test dependencies. Tests generate maps and assert properties (connectivity, constraint satisfaction, determinism).

---

## Roadmap

### Milestone 0: Skeleton (The "Hello Grid" Milestone)
**Goal:** A script that takes a minimal spec and produces a grid filled with a single tile type, with zones visible as different tile types. ASCII output to terminal.

**Done when:** `node generate.js --spec examples/basic.json` prints a grid to the terminal showing distinct zones in the right quadrants.

**Scope:**
- Project structure (src/, examples/, tests/)
- Spec loader + validator (minimal fields only, with actionable error messages)
- Seeded RNG foundation (master seed + per-stage sub-RNG helper)
- Grid data structure
- Resolve stage (size hints → dimensions)
- Partition stage (weighted quadrant — no Voronoi yet)
- ASCII renderer (terminal output, one character per tile)
- One example spec

**Not in scope:** Terrain, landmarks, fill, connections, neighbours, constraint log.

---

### Milestone 1: Terrain + Landmarks
**Goal:** Grids have edge terrain (water, cliffs, forest) and named landmarks placed in their assigned zones as rectangular footprints.

**Done when:** A port city spec produces a grid with ocean on the west edge, distinct zones, and a visibly large "castle" footprint in the north zone.

**Scope:**
- Terrain stage (edge painting, basic elevation via noise)
- Landmark stage (rectangular footprint placement, size categories, zone assignment)
- Terrain-aware partitioning (docks zone must touch water edge)
- Elevation bias (north-high, center-high, etc.)
- Spec validation for terrain + landmark fields (actionable error messages)

**Not in scope:** Fill, connections, neighbours, WFC, constraint log.

---

### Milestone 2: Fill + Connect
**Goal:** Implement the two-pass flow: coarse feasibility sketch first, then detail fill + route refinement.

**Done when:** A settlement spec first produces a valid coarse sketch (zones, landmark envelopes, primary route skeleton), then a detailed map with filled zones and refined paths. A* can pathfind from any walkable tile to any other walkable tile.

**Scope:**
- Pass 1 feasibility sketch (coarse zone geometry, landmark envelope reservation, primary route skeleton)
- Hard feasibility gate before detail fill
- Fill stage with 3-4 basic strategies (dense-buildings, sparse-buildings, natural, open)
- Connect stage split: sketch-connect (coarse) + detail-connect (final route refinement)
- Connectivity validation (flood fill — all walkable tiles reachable)
- Building templates (small/medium/large rectangles with doors)
- Constraint satisfaction log (soft constraints only; hard constraint throws implemented here)

**Not in scope:** Neighbours, strategy plugins, multiple scales.

---

### Milestone 3: Neighbour Contracts
**Goal:** Edge contracts are exported in sparse segment format. New areas can be generated with neighbour constraints.

**Done when:** Generate area A, take its north edge contract, generate area B to the north, and roads/terrain align at the boundary.

**Scope:**
- Edge contract export (sparse segment format: terrain change boundaries + connection points)
- Neighbour constraint input (merge into terrain stage, reconstruct full edge from segments)
- Cross-boundary validation (connection alignment, terrain continuity) — hard constraint, throws on failure

**Not in scope:** Multiple scales, web visualizer, Dragons integration.

---

### Milestone 3.5: WFC Fill Spike (Optional, Time-Boxed)
**Goal:** Evaluate WFC as a fill strategy without blocking the core roadmap.

**Done when:** WFC has been tested against existing specs, quality/perf tradeoffs are documented, and a clear keep/defer decision is made.

**Scope:**
- Time-boxed implementation spike only
- Side-by-side output comparison against existing fill strategies
- Decision doc: adopt now / defer

**Not in scope:** Blocking any milestone completion on WFC.

---

### Milestone 4: Settlement Polish
**Goal:** Make settlement-scale generation robust, expressive, and consistently usable.

**Done when:** A suite of settlement specs generates valid, visually distinct maps with stable quality and actionable validation errors.

**Scope:**
- Settlement-focused strategy improvements
- Better variation in route refinement (avoid overly straight corridors/roads where appropriate)
- Full settlement spec validation coverage
- Constraint log quality pass (completeness and consistency)

---

### Milestone 5: Exterior / Wilderness Scale
**Goal:** Extend the same pipeline abstraction to exterior/wilderness generation.

**Done when:** Wilderness-focused specs generate valid maps with terrain-first behavior and coherent path/landmark structure.

**Scope:**
- Wilderness strategy profile(s)
- Terrain-heavy fill behaviors
- Scale-specific validation rules for exterior use cases

---

### Milestone 6: Interior / Dungeon Scale
**Goal:** Extend the pipeline to interior-scale spaces (buildings, dungeons, rooms).

**Done when:** Interior-focused specs generate valid maps with coherent room/corridor topology and landmark fit.

**Scope:**
- Interior strategy profile(s)
- Corridor/door-centric connection behavior
- Optional interior layout passes inside larger footprints

---

### Milestone 7: Documentation + Publish
**Goal:** Package the engine for external use with clear docs and examples.

**Done when:** README/API docs are complete, example gallery exists, and npm package is published.

**Scope:**
- README and API documentation
- Example specs and ASCII output gallery
- npm package publication

---

### Milestone 8: Web Demo (Optional)
**Goal:** A browser-based demo where you edit a spec and see the map update live.

**Done when:** Live web page where someone pastes a JSON spec and sees an ASCII or simple canvas rendering of the result.

**Scope:**
- Browser bundle (ES module, no build step required)
- Simple HTML demo page
- Canvas renderer (basic — colored rectangles per tile type)
- Shareable URL (spec encoded in URL hash)
- Optional launch support (GitHub pages/blog post)

---

### Future Considerations (Post-v1)
**Builder API:** A fluent JavaScript API (`spec.zone('docks').at('west').adjacentTo('market')`) compiling to the same internal spec format. Only pursue if post-launch adoption reveals that JSON authoring is a genuine barrier.

**Dragons Integration:** Not part of this project's scope. When the engine is solid (post-Milestone 7), integration into Dragons looks like:
1. GPT generates a spec JSON (one API call, 2-5 seconds)
2. Engine produces the map (sub-second)
3. Dragons stores grid + metadata in MongoDB
4. Konva.js renders the grid using existing sprite system
5. AI narrates what the code built

This is a clean API boundary. Waystone has no knowledge of Dragons. Dragons treats Waystone as an external dependency and adapts to its output format.

---

## Success Criteria

This project succeeds if:

1. **A non-trivial spec produces a playable map in under 1 second.**
2. **The same spec + seed always produces the same map (within a version).**
3. **Every generated map is fully navigable (no orphaned areas).** Hard constraint — throws if violated.
4. **Neighbouring areas connect seamlessly at boundaries.** Hard constraint — throws if violated.
5. **Someone who has never seen the project can install it, write a spec, and generate a map in under 10 minutes.**
6. **Every generation includes a complete constraint satisfaction log** so consumers can evaluate result quality programmatically.

This project fails if:
- It becomes another sprawling system that never produces a fun result
- It has more infrastructure than generation logic
- It requires an AI to produce usable specs (specs should be human-writable)
- It gets absorbed into Dragons instead of staying standalone
- Consumers receive silently degraded output with no way to know constraints were missed

---

## Open Questions (To Resolve During Development)

1. **Zone partitioning algorithm.** Weighted quadrants are simple but blocky. Voronoi is organic but harder. Start with quadrants, upgrade if they look bad.
2. **How much elevation matters.** Start cosmetic, promote to affect placement logic if needed.
3. **WFC fill verdict.** Decided in the optional, time-boxed WFC spike (Milestone 3.5). Not assumed either way.
4. **Interior generation scope.** Footprints first, internal room layout as a separate pass later.
5. **Spec versioning.** Version the spec format from first public release (even v0.1), to set expectations. Document seed-invalidating changes explicitly in the changelog.
6. **Scale profile naming.** Keep `scale` generic and consumer-extensible while still shipping sensible default profiles.
7. **Project name.** "Waystone" is a strong candidate. Short, memorable, evocative of pathfinding and world-anchoring.

---

## Appendix: Example Specs

### A. Small Fishing Village

```json
{
  "seed": 10001,
  "size": { "width": 40, "height": 40 },
  "scale": "settlement",
  "terrain": {
    "edges": {
      "south": { "type": "ocean" },
      "north": { "type": "forest" },
      "east": { "type": "forest" },
      "west": { "type": "beach" }
    },
    "features": []
  },
  "zones": [
    { "id": "harbor", "position": "south", "density": "medium", "type": "commercial" },
    { "id": "village", "position": "center", "density": "low", "type": "residential" }
  ],
  "landmarks": [
    { "name": "The Salty Dog Inn", "zone": "harbor", "size": "medium", "type": "tavern" },
    { "name": "Lighthouse", "zone": "harbor", "size": "small", "type": "tower", "position": "corner-sw" },
    { "name": "Elder's House", "zone": "village", "size": "medium", "type": "house" }
  ],
  "connections": [
    { "from": "harbor", "to": "village", "type": "path" }
  ]
}
```

### B. Underground Crypt

```json
{
  "seed": 20002,
  "size": { "width": 30, "height": 30 },
  "scale": "interior",
  "terrain": {
    "edges": { "all": { "type": "stone-wall" } },
    "features": [
      { "type": "underground-stream", "flow": "north-to-south" }
    ]
  },
  "zones": [
    { "id": "entry", "position": "south", "density": "low", "type": "cave-natural" },
    { "id": "crypts", "position": "north", "density": "medium", "type": "constructed-stone" },
    { "id": "shrine", "position": "center", "density": "low", "type": "open-chamber" }
  ],
  "landmarks": [
    { "name": "Altar of the Forgotten", "zone": "shrine", "size": "medium", "type": "altar" },
    { "name": "Sealed Tomb", "zone": "crypts", "size": "large", "type": "tomb" }
  ],
  "connections": [
    { "from": "entry", "to": "shrine", "type": "corridor" },
    { "from": "shrine", "to": "crypts", "type": "hidden-door" }
  ]
}
```

### C. Wilderness — Forest Crossroads

```json
{
  "seed": 30003,
  "size": { "width": 50, "height": 50 },
  "scale": "wilderness",
  "terrain": {
    "edges": {
      "north": { "type": "dense-forest" },
      "south": { "type": "road", "connects": true },
      "east": { "type": "dense-forest" },
      "west": { "type": "hills" }
    },
    "features": [
      { "type": "stream", "flow": "west-to-east" },
      { "type": "clearing", "position": "center", "size": "medium" }
    ]
  },
  "zones": [
    { "id": "crossroads", "position": "center", "density": "low", "type": "clearing" },
    { "id": "bandit-camp", "position": "northwest", "density": "medium", "type": "camp" },
    { "id": "deep-woods", "position": "east", "density": "high", "type": "dense-forest" }
  ],
  "landmarks": [
    { "name": "Old Stone Bridge", "zone": "crossroads", "size": "small", "type": "bridge" },
    { "name": "Bandit Lookout", "zone": "bandit-camp", "size": "small", "type": "watchtower" },
    { "name": "Ancient Oak", "zone": "deep-woods", "size": "small", "type": "tree-landmark" }
  ],
  "connections": [
    { "from": "crossroads", "to": "bandit-camp", "type": "hidden-path" },
    { "from": "crossroads", "to": "deep-woods", "type": "trail" }
  ],
  "neighbourConstraints": {
    "south": {
      "segments": [
        { "start": 25, "end": 25, "terrain": "road", "connection": { "label": "South Road to Millhaven" } }
      ]
    }
  }
}
```

---

## Change Log

| Version | Date | Summary |
|---|---|---|
| v1 | 2026-02-15 | Initial draft |
| v2 | 2026-02-16 | Tiered validity guarantee (hard throws / soft log). Removed comparative positioning. Sparse segment edge contract format. Single global RNG with documented seed-fragility tradeoff. Always-present constraint satisfaction log. WFC fill prototyped in Milestone 2. Builder API deferred to post-v1. Dragons kept fully decoupled. Spec validation built per-milestone. |
| v3 | 2026-02-16 | Added coarse-to-fine two-pass pipeline with explicit feasibility sketch pass. Switched from global RNG to per-stage sub-RNG streams. Reordered connect/fill responsibilities around route sketching and refinement. Moved WFC into optional time-boxed Milestone 3.5. Split prior Milestone 4 into Milestones 4-7 (settlement polish, wilderness, interior/dungeon, docs/publish) and moved web demo to optional Milestone 8. Clarified `scale` as an optional strategy profile label and kept zone position optional. |

---

*This charter is a living document. Update it as decisions are made during development. The spec format will evolve — that's expected. The principles should not.*