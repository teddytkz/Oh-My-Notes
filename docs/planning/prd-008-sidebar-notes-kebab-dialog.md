# PRD-008: Sidebar Notes — per-note kebab (Rename/Delete) + Create/Rename dialog

**Version:** v1.0.0
**Status:** Approved for implementation
**Author:** Planner Agent
**Created:** 2026-07-28
**Updated:** 2026-07-28

---

## Overview

Add a three-dots (kebab) menu next to each note's name in the sidebar with **Rename** and **Delete** actions, and replace the instant-create "+" button with a **dialog** that collects the note name (reused for rename). No API, DB, or schema changes — all store methods and endpoints already exist.

## Supersedes

Consolidates and replaces the stale/overlapping drafts `prd-004-note-rename-create-dialog.md`, `prd-005-note-delete.md`, and `prd-007-note-kebab-menu.md`. Those were written before the store methods (`create`/`rename`/`delete`) and `itemCount`/409 API behavior existed; this PRD reflects the current code.

## Problem Statement

Notes are created with a hardcoded title and cannot be renamed or deleted from the sidebar. Users need per-note actions and a name prompt at creation time.

## Goals

- Per-note kebab menu with Rename and Delete.
- Delete disabled (UI) when the note has note items; API 409 remains the backstop.
- "+" opens a dialog to name the note before creation; same dialog handles rename (prefilled).

## Non-Goals

- No new API endpoints, DB tables, or migrations.
- No new store methods (already present: `create`, `rename`, `delete`).
- No inline-edit-in-row pattern (use the dialog instead, per user's "dialog" wording).

---

## Feature Specification

### User Stories

- As a user, I want a three-dots button next to each note so I can rename or delete it.
- As a user, I want Delete to be unavailable for notes that already contain messages.
- As a user, I want a dialog when creating a note so I can name it up front.

### Acceptance Criteria

- [ ] Each sidebar note row shows a kebab `Sidebar.MenuAction` (visible on hover) opening a menu with **Rename** and **Delete**.
- [ ] **Delete** is `disabled` when `note.itemCount > 0`; optionally a hint item ("Has messages") is shown when disabled.
- [ ] Clicking **Rename** opens the dialog in `rename` mode, input prefilled with `note.title`; submit calls `notesStore.rename(note.id, title)`.
- [ ] Clicking **Delete** calls `notesStore.delete(note.id)` (no dialog/confirm needed beyond the disabled guard; API 409 is backstop).
- [ ] The "+" `GroupAction` opens the dialog in `create` mode (empty input); submit calls `await notesStore.create(title)` then `goto(\`/dashboard/${notesStore.selected.id}/notes\`)`.
- [ ] Dialog closes on Cancel and after a successful submit; Enter submits, Escape cancels.
- [ ] Existing `$effect` load, active-highlight, and empty state are preserved.

---

## Technical Design

### Codebase Context (verified)

- `src/lib/notes.svelte.ts`: `create(title?: string)` POSTs `{ title: title?.trim() || "Untitled" }`; `rename(noteId, title)` PATCHes (no-ops on empty); `delete(noteId)` DELETEs and clears `selected`/`items` if it was selected. All present — **no store changes**.
- `src/routes/api/notes/+server.ts` GET returns `itemCount` (LEFT JOIN + count). `src/routes/api/notes/[noteId]/+server.ts` DELETE throws `409` when `noteItems` exist. **No API changes.**
- `src/lib/components/nav-notes.svelte`: currently renders `Sidebar.Group` "Notes" with a "+" `GroupAction` calling `create()` directly and a `{#each notesStore.notes}` of `MenuButton` links. **No per-note dropdown, no dialog.**
- Reference pattern: `src/lib/components/nav-projects.svelte` — `DropdownMenu.Root` + `DropdownMenu.Trigger` with `{#snippet child({ props })}` wrapping `Sidebar.MenuAction showOnHover` (EllipsisIcon) + `DropdownMenu.Content`/`Item`, using `useSidebar()` for `side`/`align`. **Reuse exactly.**
- UI present: `dropdown-menu`, `input`, `label`, `button`, `sidebar`. **`dialog` is NOT installed** — must be added via CLI.

### UI Changes

- `src/lib/components/nav-notes.svelte` (MODIFY):
  - Imports: `DropdownMenu` + `useSidebar` from sidebar, `EllipsisIcon`, `PencilIcon`, `Trash2Icon`, the new `Dialog` components, `Input`/`Label` (or `Field`).
  - Wrap each note's `MenuButton` with `DropdownMenu.Root` + `Sidebar.MenuAction showOnHover` (EllipsisIcon trigger), `DropdownMenu.Content` (`side`/`align` from `sidebar.isMobile`) with two `DropdownMenu.Item`s: **Rename** → `openRename(note)`, **Delete** → `notesStore.delete(note.id)` (disabled when `note.itemCount > 0`).
  - Replace the immediate `create()` call: "+" `GroupAction` sets dialog mode = `create` and opens it.
  - One shared dialog (mode flag + optional `targetNote`): `create` → empty `Input`; `rename` → `Input` prefilled with `targetNote.title`. Submit routes to `create`/`rename` accordingly.

---

## Implementation Plan

### Phase 1: Add dialog component

**Depends on:** Nothing
**Parallelizable:** No (must exist before Phase 2 imports it)

| Task | Agent   | Files                          | Description                                                                 |
| ---- | ------- | ------------------------------ | --------------------------------------------------------------------------- |
| 1.1  | Frontend Developer | `src/lib/components/ui/dialog/*` (via CLI) | Run `bun x shadcn-svelte@latest add dialog` (style `vega`) to scaffold the `dialog` component. |

### Phase 2: Wire kebab + dialog into nav-notes

**Depends on:** Phase 1

| Task | Agent   | Files                                | Description                                                                                                                                                  |
| ---- | ------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2.1  | Frontend Developer | `src/lib/components/nav-notes.svelte` | Add per-note `DropdownMenu` (replicate `nav-projects.svelte`: `MenuAction showOnHover` + EllipsisIcon + `useSidebar` side/align). Rename → `openRename(note)`; Delete → `notesStore.delete(note.id)`, `disabled` when `note.itemCount > 0`. |
| 2.2  | Frontend Developer | `src/lib/components/nav-notes.svelte` | Add one shared `Dialog` (mode `create`/`rename` + `targetNote`). "+" opens `create` mode; submit → `await notesStore.create(title)` + `goto`. Rename submit → `notesStore.rename(targetNote.id, title)`. Preserve `$effect`, active highlight, empty state. |

### Phase 3: Review

**Depends on:** Phase 2

| Task | Agent    | Description                                                                          |
| ---- | -------- | ------------------------------------------------------------------------------------ |
| 3.1  | Reviewer | Verify acceptance criteria; confirm no API/DB/schema changes; confirm store contract unchanged. |

---

## Risks & Mitigations

| Risk                          | Impact | Likelihood | Mitigation                                                        |
| ----------------------------- | ------ | ---------- | ----------------------------------------------------------------- |
| Kebab overlaps row click/nav  | Low    | Med        | `Sidebar.MenuAction` is separate from `MenuButton` link; stop propagation if needed. |
| Empty title on create         | Low    | Low        | `create` falls back to `"Untitled"`.                              |
| Delete race with API 409      | Low    | Low        | UI disables Delete when `itemCount > 0`; 409 remains backstop.    |

## Rollback Strategy

Revert `nav-notes.svelte` and remove `src/lib/components/ui/dialog/` (no schema/migration to roll back).

---

## Version History

| Version   | Date       | Summary                                            |
| --------- | ---------- | -------------------------------------------------- |
| v1.0.0    | 2026-07-28 | Initial approved plan; supersedes PRD-004/005/007. |
