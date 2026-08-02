# Changelog

## [Unreleased]

### Security

- [2026-08-02] **CRITICAL:** Fix-009 (Issue #2) — Path traversal in file deletion: DELETE `/api/notes/[noteId]/items/[itemId]` lacks path validation, attacker with DB access can delete arbitrary files via `attachment_path = '../../../.env'`. Add `node:path` resolve + startsWith check before `fs.unlink()`. OWASP A01:2021, CVSS 8.1 (`docs/planning/fix-009-critical-hotfixes-fix008.md`)
- [2026-08-02] **CRITICAL:** Fix-009 (Issue #3) — Unbounded content DoS: PATCH `/api/notes/[noteId]/items/[itemId]` accepts unlimited payloads, attacker can exhaust memory/disk. Add 65535-byte length check (MySQL TEXT limit). OWASP A04:2021, CVSS 7.5 (`docs/planning/fix-009-critical-hotfixes-fix008.md`)
- [2026-08-02] Planned: Fix-007 — WebP magic byte validation accepts RIFF-spoofed AVI/WAV. Current check (RIFF at bytes 0-3) insufficient; WebP requires RIFF at 0-3 AND `WEBP` at 8-11. Special-case `image/webp` in `validateMagicBytes()` to verify both signatures (`docs/planning/fix-007-webp-magic-bytes.md`).
- [2026-08-02] **CRITICAL:** Fix-006 — File attachment security overhaul (7 vulnerabilities, CVSS 10.0 → 5.3)
  - Move uploads outside `static/` directory, add authenticated endpoint (`src/routes/api/uploads/`)
  - Add magic byte validation to prevent MIME type spoofing
  - Add CSRF origin validation in `src/hooks.server.ts`
  - Add CSP headers to block SVG script execution
  - Add per-user storage quota (100MB)
  - Sanitize filenames before storage
  - Fix memory leak in file preview (`src/routes/dashboard/[idUser]/[idNote]/+page.svelte`)

### Added

- [2026-08-02] Planned: Chat bubble edit/delete actions — hover over message bubble shows three-dot menu with Edit (opens dialog with textarea) and Delete (confirmation dialog) options. Backend adds `PATCH`/`DELETE` endpoints at `/api/notes/[noteId]/items/[itemId]`, store gains `updateItem()`/`deleteItem()`, frontend adds `MoreVertical` icon button + dropdown menu + two dialogs in `src/routes/dashboard/[idUser]/[idNote]/+page.svelte`.
- [2026-08-02] Planned: File attachment support (PDF and images) for dashboard messages. Users can attach files via paperclip button in composer, view attachments in message bubbles, and click to open preview dialog. Files stored on filesystem in `static/uploads/:userId/:noteId/`, schema adds attachment columns to `note_items`, 10MB size limit, MIME validation for images and PDF only (`docs/planning/prd-010-file-attachments.md`).
- [2026-07-30] Planned: `users.role` (`administrator`/`user`), JWT-carried role, removal of self-registration (`/register`, `register-form.svelte`, `POST /api/auth/register`), admin-only `/dashboard/admin/users` (list/create/delete users, view another user's profile+sessions read-only), and an admin sidebar selector to view/manage a specific user's notes (full CRUD) or "All" users' notes tagged by owner. Notes API (`/api/notes*`) gains owner-or-admin authorization and `?userId=`/`?all=1` scoping, backward-compatible for non-admins (`docs/planning/prd-009-admin-roles-user-management.md`).

### Fixed

- [2026-08-02] **CRITICAL:** Fix-009 (Issue #1) — Dialog state persistence: Edit/delete dialogs (`editingItem`, `deletingItem`) survive note switching, causing wrong-item operations when user opens dialog in note A, switches to note B, saves → operates on note A's item with note B's context. Add dialog reset in `$effect` cleanup (`docs/planning/fix-009-critical-hotfixes-fix008.md`)
- [2026-07-29] Planned: auto-scroll bubble list to bottom on note selection and after sending a new item (`docs/planning/fix-005-scroll-to-bottom.md`).

- [2026-07-28] `$effect` guard: `notesStore.select(note)` now checks `notesStore.selected?.id !== idNote` before calling, preventing `items = []` clears on re-render (`src/routes/dashboard/[idUser]/[idNote]/+page.svelte`).
- [2026-07-28] `toDate()` now passes ISO strings directly to `new Date(d)` instead of appending `ZZ` (`src/routes/dashboard/[idUser]/[idNote]/+page.svelte`).
- [2026-07-28] Planned fix: `GET /api/notes` 500 (MariaDB 1064) — live `notes` table missing `content` column (schema drift vs `0002_notes.sql`). Re-run `bun db/migrate.ts` (or guarded `ALTER TABLE notes ADD COLUMN content TEXT NOT NULL DEFAULT ''`) to align DB; rewrite GET to LEFT JOIN + GROUP BY + `count()` for correct `itemCount`. Also unblocks broken `POST /api/notes` (`docs/planning/fix-004-notes-content-500.md`).

### Changed

- [2026-07-28] Planned sidebar reorder: Notes group moved ABOVE Platform (`NavNotes` before `NavMain`) in `src/lib/components/app-sidebar.svelte`. Empty-notes diagnosis: `notes` table has 5 rows all owned by `user_id=2` (`admin@admin`); demo user `demo@ohmynotes.dev` (id 1) owns 0 — so empty sidebar is per-user data scoping, not a code bug. Reviewer to decide: seed demo notes (`db/seeds/002_notes.sql`) or document (`docs/planning/fix-003-sidebar-order-empty-notes.md`).

### Added

- [2026-07-28] Planned kebab menu (Rename/Delete) next to "Notes" label + create/rename dialog: add `dialog` component, rewire "+" to open a name dialog (mode `create`/`rename`), kebab `DropdownMenu` with Rename/Delete on `notesStore.selected` (Delete disabled when `notesStore.items.length > 0`); reuses existing `POST`/`PATCH`/`DELETE /api/notes`, no backend/schema changes. **SUPERSEDED by PRD-008** (`docs/planning/prd-007-note-kebab-menu.md`)
- [2026-07-28] Planned delete action for empty notes only: sidebar three-dots "Delete" (hidden when note has items), `GET /api/notes` gains computed `itemCount`, `notesStore.delete` added; reuses existing `DELETE /api/notes/[noteId]`, no new endpoint/schema. **SUPERSEDED by PRD-008** (`docs/planning/prd-005-note-delete.md`)
- [2026-07-28] Planned notes feature with `/dashboard/:id/notes` chat-style UI and `/api/notes` CRUD (`docs/planning/prd-001-notes.md`)
- [2026-07-28] Planned sidebar note rename (inline three-dots menu) + create-with-name dialog; reuses `PATCH`/`POST /api/notes`, no new endpoints or schema. **SUPERSEDED by PRD-008** (`docs/planning/prd-004-note-rename-create-dialog.md`)
- [2026-07-28] Planned sidebar notes kebab (Rename/Delete per note) + shared create/rename dialog: add `dialog` component; per-note `DropdownMenu` (reuse `nav-projects.svelte` pattern) with Rename → `openRename(note)` and Delete → `notesStore.delete(note.id)` (disabled when `note.itemCount > 0`); "+" opens dialog (mode `create`) → `notesStore.create(title)` + `goto`; rename mode prefills `note.title`. No API/DB/schema/store changes (`docs/planning/prd-008-sidebar-notes-kebab-dialog.md`)
- [2026-07-28] Planned `note_items` table + `/api/notes/[noteId]/items` endpoints so each note holds many entries; chat send creates an item instead of appending to `notes.content` (`docs/planning/prd-002-note-items.md`)
- [2026-07-28] Planned chat UI enhancement in `src/routes/dashboard/[id]/notes/+page.svelte`: date separator pill when calendar day changes between consecutive messages (incl. first), and a muted `HH:MM` timestamp under each right-aligned bubble. UI-only; no API/store/schema changes. `createdAt` parsed robustly (Date or `YYYY-MM-DD HH:MM:SS` string).

## [Unreleased]

### Changed

- [2026-07-28] Planned fix: clicking a sidebar note now navigates to `/dashboard/{userId}/notes` (was only updating `notesStore` without navigating). Thread `userId` from dashboard pages → `AppSidebar` → `NavMain`; guarded `goto` against same-URL re-navigation (`docs/planning/fix-002-note-navigation.md`).
- [2026-07-28] Planned sidebar notes list + reachable chat page: new `src/lib/components/nav-notes.svelte` (real `notesStore.notes` list, links to `/dashboard/{note.id}/notes`, "+" create via `notesStore.create()` + `goto`), wired into `app-sidebar.svelte` REPLACING demo `NavProjects`; `dashboard/[id]/notes/+page.svelte` now reads `page.params.id` and calls `notesStore.select()` for that id. No schema/API changes.
- [2026-07-27] Root route `/` now redirects to `/login` via a server `load` that throws `redirect(307, '/login')`. Created `src/routes/+page.server.ts`; deleted the now-dead `src/routes/+page.svelte` (which only showed Login/Register links).
- [2026-07-27] Fixed vertical `Separator` in dashboard header rendering at full height: changed `class="mr-2 h-4"` → `class="mr-2 data-[orientation=vertical]:h-4"` in `src/routes/dashboard/+page.svelte` (matches `sidebar-07` pattern; equal specificity wins by source order).

### Changed

- [2026-07-28] Planned adoption of shadcn-svelte `sidebar-08` for the dashboard: run `bun x shadcn-svelte@latest add sidebar-08` (also creates the missing `nav-projects.svelte`/`nav-secondary.svelte`, fixing the broken-import compile error), DRY the duplicated `Sidebar.Provider`/`AppSidebar`/`Sidebar.Inset` shell into a new `src/routes/dashboard/+layout.svelte`, and bridge `locals.user` → `data.user` via new `src/routes/dashboard/+layout.server.ts` with a `/login` redirect guard (`docs/planning/prd-006-sidebar-08.md`).
