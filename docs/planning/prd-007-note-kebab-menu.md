# PRD-007: Note Kebab Menu (Rename / Delete) + Create/Rename Dialog

**Version:** v0.1.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28
**Updated:** 2026-07-28

---

## Overview

Add a kebab (three-dots) menu next to the "Notes" sidebar label exposing Rename and Delete actions on the selected note, and replace the direct "+" create with a dialog that prompts for the note name. Delete is guarded client-side to notes with no items.

## Problem Statement

Currently the sidebar "+" silently creates an "Untitled" note and the user cannot rename or delete notes from the sidebar. There is no way to name a note at creation time.

## Goals

- Name a note at creation via a dialog.
- Rename the selected note via the same dialog.
- Delete the selected note, only when it has no items.

## Non-Goals

- No backend changes (reuse existing `/api/notes` POST/PATCH/DELETE).
- No new store methods, no new API shapes.
- No bulk/multi-select operations.

---

## Feature Specification

### User Stories

- As a user, I want to click "+" and type a name, so that my note is created with that name.
- As a user, I want a kebab menu on "Notes" with Rename/Delete, so I can manage the selected note.
- As a user, I want Delete disabled when the note has items, so I don't lose content.

### Acceptance Criteria

- [ ] Clicking "+" opens a dialog with a text input + Confirm/Cancel (mode `create`).
- [ ] Confirm with non-empty name calls `notesStore.create(name)` then navigates to `/dashboard/{id}/notes`.
- [ ] Kebab menu shows Rename and Delete; both disabled when no note selected.
- [ ] Delete disabled when `notesStore.items.length > 0` (selected note has items).
- [ ] Rename opens the same dialog pre-filled with current title (empty if "Untitled"), mode `rename`; Confirm calls `notesStore.rename(selected.id, name)`.
- [ ] After Delete: `await notesStore.delete(selected.id)`, then navigate to first remaining note `/dashboard/{notes[0].id}/notes` or `/dashboard` if none.
- [ ] No nested `<button>` (kebab trigger is a sibling of the "+" GroupAction, not inside it).

---

## Technical Design

### Architecture Overview

Pure client-side UI change in the sidebar nav component. Reuses `notesStore` and existing API endpoints. The 409 (delete with items) and 404 (not owned) remain server-side safety; the client guard prevents the bad call.

### Codebase Context

- `src/lib/components/nav-notes.svelte` — `Sidebar.Group` "Notes" with a `Sidebar.GroupAction` "+" button (currently calls `notesStore.create()` then `goto`). Lists `notesStore.notes`. `$effect` loads notes if empty.
- `src/lib/notes.svelte.ts` — `notesStore`: `create(title?)`, `rename(id,title)`, `delete(id)`, `select(note)`, `items` (loaded by `select`). `create` defaults title to "Untitled".
- `src/routes/api/notes/[noteId]/+server.ts` — GET returns `{ note }` (no `itemCount`); `select()` loads `items`, so `notesStore.items.length` is the reliable "has items" signal. DELETE returns 409 if items exist.
- `src/lib/components/ui/` — has `dropdown-menu`, `button`, `input`, `label`, `field`; **no `dialog`**.
- `src/lib/components/ui/sidebar/sidebar-group-action.svelte` — renders an absolutely-positioned `<button>` at `right-3` (`absolute top-3.5 right-3 ...`). `Sidebar.Group` is `relative`.

### Header-Action Layout Decision

**Approach (a) — two sibling absolutely-positioned actions.** Keep the existing "+" as `Sidebar.GroupAction` (renders `<button>` at `right-3`). Add the kebab as a sibling `DropdownMenu` whose `DropdownMenuTrigger` is given the same absolute classes but `right-9` (e.g. `class="absolute top-3.5 right-9 ..."`). Both are siblings inside the `relative` `Sidebar.Group`. This avoids nesting a `<button>` (the trigger) inside the GroupAction's `<button>` (invalid HTML). Approach (b) — wrapping both in a flex container — is rejected because it would nest the trigger button inside the GroupAction button.

### UI Changes

- New `Dialog.Root` with `mode: 'create' | 'rename'` state and a `name` string state.
- Single dialog reused for create and rename (pre-fill on rename).
- Kebab `DropdownMenu` with two `DropdownMenuItem`s (Rename, Delete).

---

## Implementation Plan

### Phase 1: Add dialog + modify nav-notes

**Depends on:** Nothing
**Parallelizable:** No (single component + one added dep)

| Task | Agent            | Files                                              | Description                                                                 |
| ---- | ---------------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| 1.1  | Frontend Developer | (add) `src/lib/components/ui/dialog/*`           | `bun x shadcn-svelte@latest add dialog` (bits-ui already installed)         |
| 1.2  | Frontend Developer | `src/lib/components/nav-notes.svelte`            | Add dialog (create/rename mode), kebab DropdownMenu, guard Delete, rewire "+" |

**Sub-Agent Guidance:**

- Task 1.1 is a CLI add — no manual code.
- Task 1.2 is atomic: import `Dialog` from `$lib/components/ui/dialog/index.js`, `DropdownMenu*` from dropdown-menu, `ellipsis-vertical` from `@lucide/svelte`. Replace `create()` with `openDialog('create')`. Add `openDialog(mode)`, `confirm()`, `onDelete()`. Keep the `$effect` load and the note list rendering unchanged.

### Phase 2: Review & Documentation

**Depends on:** Phase 1

| Task | Agent             | Description                                              |
| ---- | ----------------- | -------------------------------------------------------- |
| 2.1  | Debugger/Reviewer | Verify acceptance criteria; check no nested `<button>`   |
| 2.2  | Documentation     | Update changelog entry only (no API/behavior doc change) |

---

## Risks & Mitigations

| Risk                          | Impact | Likelihood | Mitigation                                              |
| ----------------------------- | ------ | ---------- | ------------------------------------------------------- |
| Nested button (invalid HTML)  | Med    | Med        | Kebab trigger is a sibling at `right-9`, not in GroupAction |
| Dialog add pulls new dep      | Low    | Low        | bits-ui already installed; no new npm dep               |
| Rename of "Untitled" pre-fill | Low    | Low        | Pre-fill empty when title is "Untitled"                 |

## Rollback Strategy

Revert `src/lib/components/nav-notes.svelte` to prior version; remove `src/lib/components/ui/dialog/` if added. No DB/migration impact.

---

## Version History

| Version   | Date       | Summary            |
| --------- | ---------- | ------------------ |
| v0.1.0    | 2026-07-28 | Initial draft      |
