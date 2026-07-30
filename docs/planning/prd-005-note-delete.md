# PRD-005: Delete Note (empty-only)

**Version:** v0.1.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28

---

## Overview

Add a "Delete" action to the per-note three-dots sidebar menu, shown only when the note has no `note_items` yet. Reuses the existing `DELETE /api/notes/[noteId]` endpoint — no new endpoint, table, or migration.

## Problem Statement

Notes can currently only be renamed from the sidebar. There is no way to delete a note, and deleting a note that already holds items would silently discard content. We want deletion available, but only for empty notes, to avoid accidental data loss.

## Goals

- Show a "Delete" item in the sidebar three-dots menu for a note only when it has zero items.
- Remove the note from the store and clear selection on success.

## Non-Goals

- No delete for notes that already have items (menu item hidden when items exist).
- No new API endpoint, DB table, or migration (`itemCount` is a computed query field).

---

## Feature Specification

### User Stories

- As a user, I want to delete an empty note from the sidebar so I can clean up unused notes.
- As a user, I want the delete option hidden for notes that contain items so I don't lose content.

### Acceptance Criteria

- [ ] `GET /api/notes` returns each note with an `itemCount` field (number).
- [ ] `notesStore` exposes `delete(noteId)` that calls `DELETE /api/notes/[noteId]`, removes the note from `notes`, and clears `selected`/`items` when it was selected.
- [ ] The three-dots menu shows "Delete" only when `note.itemCount` is `0` or `undefined`.
- [ ] After delete, the sidebar list and store state reflect the removal.

---

## Technical Design

### Codebase Context

- `DELETE /api/notes/[noteId]` already exists (ownership-checked, returns `{ success: true }`).
- `GET /api/notes` returns `{ notes: Note[] }` without item count.
- `notesStore` (`src/lib/notes.svelte.ts`) has `notes`, `selected`, `items`, `load`, `select`, `loadItems`, `addItem`, `create`, `rename` — no `delete` yet.
- Sidebar list: `src/lib/components/nav-main.svelte` (three-dots `DropdownMenu` mirroring `nav-projects.svelte`, currently only "Rename").
- `noteItems` table exported from `src/lib/server/db/schema.ts`.

### API Changes

- `GET /api/notes` (`src/routes/api/notes/+server.ts`): select all `notes` columns plus
  `itemCount: sql<number>\`(select count(*) from ${noteItems} where ${noteItems.noteId} = ${notes.id})\``
  (import `sql` from `drizzle-orm`, `noteItems` from schema). Keep `order by updatedAt desc`. Response stays `{ notes: Note[] }`; each note gains `itemCount`. Read-only change, no migration.

### Data Model

- No schema change. `itemCount` is a computed query field, not a column.

### Store Changes

- Add `itemCount?: number` to the `Note` type (optional, backward-safe).
- Add `async delete(noteId: number)`: `DELETE /api/notes/${noteId}`; on success filter the note out of `this.notes`; if `this.selected?.id === noteId`, set `this.selected = null` and `this.items = []`; route errors into `this.error`.

### UI Changes

- `src/lib/components/nav-main.svelte`: in the three-dots `DropdownMenu.Content`, add a "Delete" `DropdownMenu.Item` (optional Trash2 icon), rendered only when `{#if !note.itemCount}` (0 or undefined). `onSelect={() => notesStore.delete(note.id)}`. Keep the existing "Rename" item.

---

## Implementation Plan

### Phase 1: Backend + Store + UI

**Depends on:** Nothing
**Parallelizable:** No (store type feeds UI; backend feeds store)

| Task | Agent            | Files                                              | Description                              |
| ---- | --------------- | -------------------------------------------------- | ---------------------------------------- |
| 1.1  | Backend Developer | `src/routes/api/notes/+server.ts`                  | Add `itemCount` subquery to GET handler  |
| 1.2  | Frontend Developer | `src/lib/notes.svelte.ts`                          | Add `itemCount` to `Note`; add `delete`  |
| 1.3  | Frontend Developer | `src/lib/components/nav-main.svelte`               | Add conditional "Delete" menu item       |

### Phase 2: Review

**Depends on:** Phase 1

| Task | Agent    | Description                                          |
| ---- | -------- | ---------------------------------------------------- |
| 2.1  | Reviewer  | Verify acceptance criteria; confirm no regressions   |

---

## Risks & Mitigations

| Risk                       | Impact | Likelihood | Mitigation                                          |
| -------------------------- | ------ | ---------- | --------------------------------------------------- |
| Delete shown for note with items | High   | Low        | Render only when `!note.itemCount` (0 or undefined) |
| Stale `selected` after delete    | Med    | Low        | Clear `selected`/`items` when deleted note was selected |

## Rollback Strategy

All changes are additive/read-only (computed field + store method + UI item). Revert the three files to drop the feature; no data or migration to roll back.

---

## Version History

| Version   | Date       | Summary |
| --------- | ---------- | ------- |
| v0.1.0    | 2026-07-28 | Initial |
