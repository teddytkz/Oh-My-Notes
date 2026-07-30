# PRD-002: Note Items (Many Content Entries per Note)

**Version:** v1.0.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28
**Updated:** 2026-07-28

---

## Overview

Extend the notes feature (PRD-001) so a single note holds MANY separate content entries ("items"), each its own database record, instead of one concatenated `content` blob. The chat input already appears when a note is selected; this plan changes the data model and the send path to create items rather than append to `content`.

## Problem Statement

PRD-001 stored all of a note's content in a single `notes.content` TEXT column, with the API `PATCH`ing `content + "\n" + text`. This makes individual entries unaddressable, unordered beyond string position, and hard to edit/delete independently. The user wants each note to support many entries, added via the chat input when a note is clicked.

## Goals

- Persist each note entry as its own row in a new `note_items` table.
- Expose list/create endpoints for items under `/api/notes/[noteId]/items`.
- Render chat bubbles from `note_items` and send via a new item POST.
- Keep the existing note CRUD intact; stop writing to `notes.content`.

## Non-Goals

- Editing or deleting individual items (out of scope; rows are append-only for now).
- Rich text / markdown per item.
- Note sharing, search, or tagging.

---

## Feature Specification

### User Stories

- As a logged-in user, I want to click a note and see its entries as separate bubbles.
- As a logged-in user, I want to send a message in a selected note and have it stored as its own entry.

### Acceptance Criteria

- [ ] `note_items` table exists with FK to `notes` ON DELETE CASCADE.
- [ ] GET `/api/notes/[noteId]/items` returns owned items ordered by `created_at` ASC.
- [ ] POST `/api/notes/[noteId]/items` creates an item for an owned note and returns it.
- [ ] Both item endpoints reject unauthorized / non-owned access with 401/404.
- [ ] `NotesStore` exposes `items`, `loadItems(noteId)`, `addItem(noteId, content)`; `select(note)` loads items.
- [ ] `+page.svelte` renders bubbles from `notesStore.items` and sends via `addItem`.
- [ ] `notes.content` is no longer written by the send path (left in place, unused).

---

## Technical Design

### Architecture Overview

Additive change on top of PRD-001. A note (1) owns many note_items (N). The chat "send" action becomes an item creation instead of a content append. Ownership is enforced by checking the parent note's `user_id`.

### Codebase Context

- Schema uses `mysqlTable`, snake_case columns, `int` PK autoincrement, `timestamp` (`src/lib/server/db/schema.ts`).
- API routes reuse `locals.user` for auth and a `getOwnedNote` helper pattern (`src/routes/api/notes/[noteId]/+server.ts`).
- Frontend store is a Svelte 5 class with `$state` (`src/lib/notes.svelte.ts`); page reads `notesStore.selected.content.split("\n")` for bubbles and `PATCH`es content on send (`src/routes/dashboard/[id]/notes/+page.svelte`).
- Migrations are plain SQL under `db/migrations/` (e.g. `0002_notes.sql`), applied via `db/migrate.ts`.

### Data Model

New table: `note_items`

| Column       | Type        | Notes                                          |
|--------------|-------------|------------------------------------------------|
| id           | int         | PK, autoincrement                              |
| note_id      | int         | FK to `notes.id` ON DELETE CASCADE, notNull    |
| content      | text        | NOT NULL                                       |
| created_at   | timestamp   | defaultNow, notNull                            |

`notes.content` is retained but becomes unused (minimal change — do NOT drop). Stop writing to it from the send path.

### API Changes

Base path: `/api/notes/[noteId]/items`

| Method | Path        | Auth | Request Body       | Response                  |
|--------|-------------|------|--------------------|---------------------------|
| GET    | `/`        | Yes  | —                  | `{ items: NoteItem[] }`   |
| POST   | `/`        | Yes  | `{ content: string }` | `{ item: NoteItem }`   |

NoteItem type: `{ id: number; noteId: number; createdAt: string; content: string }`.

Existing `/api/notes` and `/api/notes/[noteId]` (GET/PATCH/DELETE) remain. PATCH is no longer used by the chat send; `notes.content` stays untouched.

### UI Changes

- `src/lib/notes.svelte.ts`: add `items = $state<NoteItem[]>([])`; `loadItems(noteId)` GETs items; `addItem(noteId, content)` POSTs and prepends/appends to `items`; `select(note)` calls `loadItems` after fetching the note.
- `src/routes/dashboard/[id]/notes/+page.svelte`: `bubbles` derived from `notesStore.items` (not `selected.content`); `send()` calls `notesStore.addItem(selected.id, text)` and clears input. Input already shows when a note is selected.

---

## Implementation Plan

### Phase 1: Data Layer

**Depends on:** Nothing
**Parallelizable:** No

| Task | Agent        | Files                                              | Description                                              |
|------|--------------|----------------------------------------------------|----------------------------------------------------------|
| 1.1  | Data Engineer | `db/migrations/0003_note_items.sql`               | Create `note_items` table with FK ON DELETE CASCADE.     |
| 1.2  | Data Engineer | `src/lib/server/db/schema.ts`                     | Add drizzle `noteItems` table + `NoteItem` type.         |

**Sub-Agent Guidance:**

- Task 1.1 and 1.2 are atomic and must stay in sync (column names/types).
- Do not drop `notes.content`.

### Phase 2: Backend

**Depends on:** Phase 1

| Task | Agent            | Files                                                       | Description                                              |
|------|------------------|-------------------------------------------------------------|----------------------------------------------------------|
| 2.1  | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts`           | GET (list owned items ASC) + POST (create item).         |

**Sub-Agent Guidance:**

- Reuse `getOwnedNote` ownership check (or inline `eq(notes.userId, locals.user.id)`).
- POST validates `content` is a non-empty string; 400 on missing.

### Phase 3: Frontend

**Depends on:** Phase 2

| Task | Agent            | Files                                                       | Description                                              |
|------|------------------|-------------------------------------------------------------|----------------------------------------------------------|
| 3.1  | Frontend Developer | `src/lib/notes.svelte.ts`                                  | Add `items`, `loadItems`, `addItem`; wire into `select`. |
| 3.2  | Frontend Developer | `src/routes/dashboard/[id]/notes/+page.svelte`             | Render bubbles from `items`; send via `addItem`.         |

**Sub-Agent Guidance:**

- 3.1 and 3.2 can be done in parallel once the API contract (NoteItem shape) is fixed.

### Phase 4: Review & Documentation

**Depends on:** All implementation phases

| Task | Agent             | Description                                        |
|------|-------------------|----------------------------------------------------|
| 4.1  | Reviewer          | Verify ownership checks, item ordering, error handling, and UI flow. |
| 4.2  | Documentation     | Update `README.md` and `docs/planning/changelog.md`. |

---

## Risks & Mitigations

| Risk                              | Impact | Likelihood | Mitigation                                          |
|-----------------------------------|--------|------------|-----------------------------------------------------|
| Orphaned items on note delete     | Medium | Low        | FK ON DELETE CASCADE handles cleanup.               |
| Stale `notes.content` confusion   | Low    | Medium     | Leave column; document as unused; never write it.   |
| Auth bypass on item routes        | High   | Low        | Reuse `getOwnedNote` ownership pattern.             |

## Rollback Strategy

- Revert migration `0003_note_items.sql` (drops `note_items`).
- Remove the items API route and store/page changes; `notes.content` remains usable by reverting the send path to PATCH.

---

## Version History

| Version   | Date   | Summary |
| --------- | ------ | ------- |
| v1.0.0    | 2026-07-28 | Initial draft |
