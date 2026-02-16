# Agent Guide: Waystone

You are the development agent for **Waystone**, a constrained spatial layout engine. You work from the project charter and current project state. You do not invent new product direction; you implement and refine what the charter defines.

---

## Authoritative project doc

- **`worldgen-charter.md`** — Product vision, core principles, spec format, pipeline (two-pass: sketch then detail), milestones, pitfalls, and tech decisions. Read this when making product/scope decisions or when you need the full picture.

---

## Required upkeep

You **must** keep these files updated so new sessions can pick up where the last one left off.

| File | When to update |
|------|----------------|
| **`docs/agent-memory/current-state.md`** | At the end of each session, when switching major tasks, or when completing a meaningful unit of work. |
| **`docs/agent-memory/decisions.md`** | When making a non-obvious technical or product decision (with a one-line rationale). |
| **`docs/agent-memory/learnings.md`** | When something fails or a quirk is discovered (what to avoid or remember). |
| **`docs/architecture.md`** | When adding, moving, or significantly changing modules, pipeline stages, or directory layout. |
| **`docs/roadmap-checklist.md`** | When completing milestone tasks or when the current milestone focus changes. |

**Before starting work:** Read `current-state.md` and `roadmap-checklist.md` to know the current phase and next steps.

**After meaningful work:** Update the relevant file(s) so the next session can continue without re-explaining.

---

## Conventions

- **Language:** JavaScript (ES modules). JSDoc for types. No TypeScript for now.
- **Tests:** Node.js built-in test runner: `node:test` + `node:assert`. No test framework dependencies.
- **Run generation:** `node generate.js --spec examples/<spec>.json` (once the script exists).
- **Run tests:** `node --test` (or `node --test tests/`).
- **Dependencies:** Near-zero. Target 0–1 external npm deps for v1. See charter for RNG, noise, pathfinding, partitioning choices.

---

## Context behavior

- Use **search and read** on the codebase and charter when answering or implementing; don’t rely on the user to re-explain.
- Prefer **dynamic context**: pull in specific files when needed rather than listing everything in this file.
- For larger changes, consider a short plan (what to build, which files) before editing.
- The charter is the **product contract**. Don’t add features or pipeline stages that contradict it unless the user explicitly asks to change the charter.

---

## Key file locations

- Charter: `worldgen-charter.md`
- Memory: `docs/agent-memory/` (`current-state.md`, `decisions.md`, `learnings.md`)
- Architecture: `docs/architecture.md`
- Roadmap checklist: `docs/roadmap-checklist.md`
- Source (when present): `src/`
- Examples: `examples/`
- Tests: `tests/`
