# PRD-004: Note Rename (inline) + Create-with-Name Dialog

**Version:** v0.1.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28

---

## Overview

Add a per-note three-dots menu with inline rename, and a lightweight create dialog that lets the user name a note before it is created. No new API endpoints, DB, or schema changes — reuses existing `PATCH /api/notes/[noteId]` and `POST /api/notes`.

## Problem Statement

Currently notes are created with a hardcoded `"Untitled"` title and cannot be renamed from the sidebar, forcing users to create then rename elsewhere. This adds friction to organizing notes.

## Goals

- Rename a note inline from the sidebar via a three-dots menu.
- Name a note at creation time via a dialog.

## Non-Goals

- No new API endpoints, DB tables, or migrations.
- No new `dialog` component dependency (modal built with Tailwind + existing `Input`/`Button`).

---

## Feature Specification

### User Stories

- As a user, I want a three-dots button next to each note so I can rename it inline.
- As a user, I want a dialog when creating a note so I can name it up front.

### Acceptance Criteria

- [ ] Each sidebar note row shows a three-dots `MenuAction` (visible on hover), opening a menu with "Rename".
- [ ] Clicking "Rename" turns the title into an `<input>`; Enter/blur commits via `notesStore.rename`, Escape cancels.
- [ ] `notesStore.rename` PATCHes the title, updates `notes` (and `selected` if applicable), and no-ops on empty/whitespace title.
- [ ] "Create notes" opens a Tailwind modal with an `Input` for the name; confirm calls `notesStore.create(title)` and closes; cancel closes.
- [ ] `notesStore.create(title?)` POSTs `{ title: title?.trim() || "Untitled" }`.
- [ ] `openNote(note)` navigation remains intact.

---

## Technical Design

### Codebase Context

- `notesStore` (`src/lib/notes.svelte.ts`): `create()` currently POSTs `{ title: "Untitled" }`; no `rename` method.
- Sidebar list: `src/lib/components/nav-main.svelte` renders `{#each notesStore.notes as note}` with `Sidebar.MenuButton` + `openNote`.
- Reference menu pattern: `src/lib/components/nav-projects.svelte` uses `DropdownMenu.Root` + `DropdownMenu.Trigger` with `{#snippet child({ props })}` wrapping `Sidebar.MenuAction showOnHover` (EllipsisIcon) + `DropdownMenu.Content`/`Item`.
- UI available: `dropdown-menu`, `input`, `button`, `sidebar` (`Sidebar.MenuAction`), `label`. No `dialog` installed.
- API: `PATCH /api/notes/[noteId]` accepts `{ title?, content? }` → `{ note }`; `POST /api/notes` accepts `{ title?, content? }` → `{ note }`. Both ownership-checked.

### UI Changes

- `nav-main.svelte`: add `DropdownMenu` per note (mirror `nav-projects.svelte`); inline-edit state (`editingId`, `editTitle`); Tailwind modal for create.

---

## Implementation Plan

### Phase 1: Store + UI

**Depends on:** Nothing
**Parallelizable:** No (both touch related flows; UI depends on store method names)

| Task | Agent            | Files                                          | Description                                                                 |
| ---- | ---------------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| 1.1  | Backend Developer | `src/lib/notes.svelte.ts`                      | Change `create(title?: string)` to POST `{ title: title?.trim() || "Untitled" }`; add `async rename(noteId, title)` (validate non-empty; PATCH; update `notes` + `selected`). |
| 1.2  | Frontend Developer | `src/lib/components/nav-main.svelte`           | Add three-dots `DropdownMenu` per note → inline rename; "Create notes" → Tailwind modal with `Input`+`Button` calling `notesStore.create(title)`. Keep `openNote`. |

### Phase 2: Review

**Depends on:** Phase 1

| Task | Agent    | Description                                              |
| ---- | -------- | -------------------------------------------------------- |
| 2.1  | Reviewer | Verify acceptance criteria; confirm no API/DB changes.   |

---

## Risks & Mitigations

| Risk                          | Impact | Likelihood | Mitigation                                              |
| ----------------------------- | ------ | ---------- | ------------------------------------------------------- |
| Inline input steals row click | Low    | Med        | Stop click propagation on input/menu; Escape/blur exits |
| Empty title on create         | Low    | Low        | `create` falls back to `"Untitled"`                     |

## Rollback Strategy

Revert the two edited files to their prior state (no schema/migration to roll back).

---

## Version History

| Version   | Date       | Summary            |
| --------- | ---------- | ------------------ |
| v0.1.0    | 2026-07-28 | Initial draft      |
