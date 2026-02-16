# Decisions log

Non-obvious technical or product decisions, with brief rationale. Append new entries at the bottom.

---

## Format

Each entry: **Decision** — one-line rationale.

---

## Entries

- **RNG: per-stage sub-RNGs from master seed** — Reduces cross-stage coupling when logic changes; keeps spec-edit iteration more stable than a single global RNG.
- **Two-pass pipeline: feasibility sketch then detail** — Ensures coarse layout (zones, landmark envelopes, route skeleton) is valid before fill; avoids fill blocking connectivity.
- **AGENTS.md + docs/agent-memory + architecture + roadmap checklist** — Gives the agent persistent context and clear upkeep obligations so new sessions resume without re-explaining.

- **Terrain-aware partition: water/ocean/sea cells left unzoned** — So zones like "docks" occupy only land cells adjacent to the water edge; ocean stays visually distinct and non-walkable in later passes.
- **Landmark footprints: list of rects, no per-cell layer** — Renderer derives "in landmark" from rects; keeps grid state simple and avoids syncing two sources of truth.
- **Fill: skeleton margin (3 cells) + door faces most open neighbors** — Avoids buildings walling off roads; connectivity validation then passes without retries.
- **Connections are required by default (`required !== false`)** — Prevents silent route drops; callers can opt into degraded behavior intentionally.
- **Validation flags are spec-driven (`validation.hardFailConnections`, `validation.hardFailLandmarks`)** — Keeps strict mode default while allowing controlled soft-fail runs for experimentation.
- **Partition now hard-fails on zero-cell zones** — Enforces that every declared zone is spatially realized before downstream stages.
- **Landmark placement uses deterministic size fallback (large→medium→small)** — Improves placement success while preserving predictable behavior and explicit failure reporting.
- **Neighbour boundary retry: max 3 attempts (seed, seed+1, seed+2) when neighbourConstraints present** — Fill/connect can overwrite constrained edges; retrying with a different seed gives a chance to satisfy boundary without changing the spec; then throw with clear error.

*(Add new decisions here as they are made.)*
