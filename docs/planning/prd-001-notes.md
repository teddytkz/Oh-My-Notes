# PRD-001: Notes Feature

**Version:** v1.0.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28
**Updated:** 2026-07-28

---

## Overview

Add a notes feature to the existing SvelteKit app. Users can create and manage notes inside a dashboard page. The UI is chat-inspired: a left sidebar lists notes, the right panel shows the selected note or an empty editor, and new notes are created through a chat-like input.

## Problem Statement

The app currently only has users and a dashboard shell. There is no way to create or persist notes. This feature introduces minimal note-taking functionality while reusing the existing auth, database, and UI patterns.

## Goals

- Persist notes tied to a user in MariaDB.
- Expose CRUD APIs under `/api/notes`.
- Add `/dashboard/:id/notes` with a chat-style notes UI.
- Keep implementation minimal and aligned with existing conventions.

## Non-Goals

- Rich text editor or markdown support.
- Note sharing, tagging, or search.
- Real-time collaboration.
- Client-side caching beyond standard SvelteKit load functions.

---

## Feature Specification

### User Stories

- As a logged-in user, I want to open `/dashboard/:id/notes` and see my notes in a sidebar.
- As a logged-in user, I want to select a note and view/edit its content in a chat-like panel.
- As a logged-in user, I want to create a new note from a chat-style input.

### Acceptance Criteria

- [ ] `notes` table exists with required columns and FK to `users.id`.
- [ ] `/api/notes` supports list, create, get, update, and delete.
- [ ] `/dashboard/:id/notes` is protected by existing auth guard.
- [ ] Left sidebar lists notes for the current user/dashboard.
- [ ] Right panel renders selected note content or an empty editor.
- [ ] Chat-like input creates a new note and selects it.
- [ ] Errors use `throw error()` and return appropriate HTTP status codes.

---

## Technical Design

### Architecture Overview

Reuse the existing SvelteKit server load/auth pattern, drizzle-orm schema, and API route layout. The notes page is a dynamic route under `/dashboard/:id/notes`. API routes live under `src/routes/api/notes/`.

### Codebase Context

- Auth is enforced in `+page.server.ts` via `locals.user`.
- DB access is server-only under `src/lib/server/db/`.
- Existing schema uses `mysqlTable`, snake_case columns, and `timestamp`.
- UI uses shadcn-svelte components and Tailwind v4.

### Data Model

New table: `notes`

| Column       | Type            | Notes                              |
|--------------|-----------------|------------------------------------|
| id           | int             | PK, autoincrement                  |
| user_id      | int             | FK to `users.id`                   |
| title        | varchar(255)    | nullable                           |
| content      | text            | nullable                           |
| created_at   | timestamp       | defaultNow, notNull                |
| updated_at   | timestamp       | defaultNow, notNull, onUpdate      |

### API Changes

Base path: `/api/notes`

| Method | Path        | Auth | Request Body            | Response               |
|--------|-------------|------|-------------------------|------------------------|
| GET    | `/`        | Yes  | —                       | `{ notes: Note[] }`    |
| POST   | `/`        | Yes  | `{ title?, content? }`  | `{ note: Note }`       |
| GET    | `/:noteId` | Yes  | —                       | `{ note: Note }`       |
| PATCH  | `/:noteId` | Yes  | `{ title?, content? }`  | `{ note: Note }`       |
| DELETE | `/:noteId` | Yes  | —                       | `204`                  |

All routes validate ownership via `user_id`.

### UI Changes

New route: `/dashboard/:id/notes`

Files:
- `src/routes/dashboard/[id]/notes/+page.server.ts` — auth guard + load notes list and selected note.
- `src/routes/dashboard/[id]/notes/+page.svelte` — chat-style layout.
- `src/lib/components/notes/notes-sidebar.svelte` — note list.
- `src/lib/components/notes/note-editor.svelte` — chat-like editor/viewer.
- `src/lib/components/notes/note-chat-input.svelte` — chat-style input.

Layout:
- Left sidebar: scrollable list of notes with title/date.
- Right panel: message-bubble style blocks for note content, with a bottom input bar.

---

## Implementation Plan

### Phase 1: Data Layer

**Depends on:** Nothing
**Parallelizable:** No — backend and frontend depend on schema and API.

| Task | Agent       | Files                                      | Description                                      |
|------|-------------|--------------------------------------------|--------------------------------------------------|
| 1.1  | Data Engineer | `db/migrations/0002_notes.sql`             | Add `notes` table with FK, timestamps, and indexes. |
| 1.2  | Data Engineer | `src/lib/server/db/schema.ts`             | Add drizzle `notes` table and `Note` type.       |

**Sub-Agent Guidance:**

- Task 1.1 is atomic.
- Task 1.2 is atomic.

### Phase 2: Backend

**Depends on:** Phase 1

| Task | Agent       | Files                                      | Description                                      |
|------|-------------|--------------------------------------------|--------------------------------------------------|
| 2.1  | Backend Developer | `src/routes/api/notes/+server.ts`       | Implement list/create handler.                   |
| 2.2  | Backend Developer | `src/routes/api/notes/[noteId]/+server.ts` | Implement get/update/delete handler.             |
| 2.3  | Backend Developer | `src/lib/server/notes.ts`               | Add minimal query helpers for notes CRUD.        |

**Sub-Agent Guidance:**

- Task 2.1 and 2.2 can be done in parallel if 2.3 is split: shared helpers first, then route handlers.

### Phase 3: Frontend

**Depends on:** Phase 2

| Task | Agent       | Files                                      | Description                                      |
|------|-------------|--------------------------------------------|--------------------------------------------------|
| 3.1  | Frontend Developer | `src/routes/dashboard/[id]/notes/+page.server.ts` | Auth guard + load notes and selected note.       |
| 3.2  | Frontend Developer | `src/routes/dashboard/[id]/notes/+page.svelte` | Chat-style two-panel layout.                     |
| 3.3  | Frontend Developer | `src/lib/components/notes/notes-sidebar.svelte` | Note list with selection state.                  |
| 3.4  | Frontend Developer | `src/lib/components/notes/note-editor.svelte` | Bubble-style note viewer/editor.                 |
| 3.5  | Frontend Developer | `src/lib/components/notes/note-chat-input.svelte` | Chat-like input to create notes.                 |

**Sub-Agent Guidance:**

- Tasks 3.3, 3.4, and 3.5 are independent components and can be built in parallel.
- Task 3.2 depends on component APIs being stable.

### Phase 4: Review & Documentation

**Depends on:** All implementation phases

| Task | Agent             | Description                                        |
|------|-------------------|----------------------------------------------------|
| 4.1  | Reviewer          | Verify auth, ownership checks, error handling, and UI flows. |
| 4.2  | Documentation     | Update `README.md` and `docs/planning/changelog.md`. |

---

## Risks & Mitigations

| Risk                              | Impact | Likelihood | Mitigation                                   |
|-----------------------------------|--------|------------|----------------------------------------------|
| Migration FK constraint fails     | Medium | Low        | Ensure `users.id` exists before deploy.       |
| Large note content in UI          | Low    | Medium     | Use simple textarea/bubbles; no rich text.    |
| Auth bypass in API routes         | High   | Low        | Reuse `locals.user` pattern; never trust client IDs. |

## Rollback Strategy

- Revert migration `0002_notes.sql` if schema issues arise.
- Remove API routes and notes page files; dropping the table is optional if data loss is acceptable.

---

## Version History

| Version   | Date   | Summary |
| --------- | ------ | ------- |
| v1.0.0    | 2026-07-28 | Initial draft |
