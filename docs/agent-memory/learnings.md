# Learnings

Things that didn’t work, quirks, or “remember for next time.” Append as we go.

---

## Format

- Short note + what we learned or what to avoid.

---

## Entries

- **PowerShell:** Use `;` not `&&` for chaining commands in scripts/agents (e.g. `cd dir; node --test`).
- **Connectivity validation:** Start flood fill from a road cell (not first walkable) so the main network is one component; otherwise a small enclosed pocket can be the first walkable and we undercount reachable tiles.
- **Silent skips compound quickly:** `continue` on failed partition/connection/landmark steps hid broken intent; hard-fail defaults with optional per-spec soft-fail flags are safer.
- **Terrain noise should be seeded once per stage:** Calling RNG per cell ties output to traversal order and makes refactors unexpectedly seed-breaking.
