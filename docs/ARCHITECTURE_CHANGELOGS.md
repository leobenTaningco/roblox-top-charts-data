# Architecture Change Log

## Purpose

This document records meaningful architectural changes made to Roblox Analytics.

It provides agents with recent architectural context, prevents repeated investigations, and helps identify discrepancies between the current implementation, technical documentation, and the generated Understand Anything knowledge graph.

This document complements `docs/ARCHITECTURE.md`. It does not replace it.

## Instructions for Agents

Before consulting Understand Anything or independently exploring unfamiliar parts of the repository:

1. Read this document.
2. Check the latest entries for changes affecting your task.
3. Review any documented architectural decisions, affected files, and known limitations.
4. Consult `docs/ARCHITECTURE.md` for the broader technical architecture.
5. Only then consult the Understand Anything knowledge graph when additional dependency or code-navigation context is needed.

### Important

- This document records changes, not the entire architecture.
- Do not assume the knowledge graph reflects the latest implementation.
- Do not assume older change-log entries describe current behavior.
- Verify relevant information against the actual source code.
- If information is missing, investigate rather than inventing architectural details.

## Change Entries

New entries must be added at the top, keeping the newest changes first.

### [YYYY-MM-DD] - [Change Title]

**Scope:**
Brief description of the task or refactoring.

**Files affected:**
- `path/to/file.ts`
- `path/to/another-file.ts`

**Previous architecture:**
Describe the relevant previous responsibilities, dependencies, or data flow.

**Changes introduced:**
Describe what changed and why.

**Architectural impact:**
- Responsibilities moved, added, or removed.
- Dependencies introduced or eliminated.
- Data-flow changes.
- Important behavior or compatibility considerations.

**Understand Anything references:**
- Relevant graph nodes, modules, or relationships.
- Whether the graph was regenerated.
- Any references that may now be outdated.

**Documentation updates:**
- Sections of `docs/ARCHITECTURE.md` updated.
- Other documentation affected.

**Validation:**
- Tests and checks performed.
- Outstanding issues or unverified behavior.

---

## Current Architectural Concerns

Maintain only actively relevant architectural concerns here.

| Concern | Affected Area | Status |
|---|---|---|
| [Description] | [Module or subsystem] | Investigating |

Remove or update entries when they are resolved.

---

## Maintenance Rules

1. Every meaningful architectural refactoring must produce a change-log entry.
2. Update `docs/ARCHITECTURE.md` when its documented implementation becomes outdated.
3. Refresh Understand Anything when structural changes materially affect its generated graph.
4. Never claim that the graph was refreshed unless regeneration was actually completed.
5. If graph regeneration is not performed, explicitly record that its references may be stale.
6. Keep entries concise, factual, and useful to future agents.
7. Do not duplicate entire source files or existing technical documentation.