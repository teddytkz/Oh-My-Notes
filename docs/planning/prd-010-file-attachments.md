# PRD-010: File Attachments for Messages

**Version:** v1.0.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-08-02
**Updated:** 2026-08-02

---

## Overview

Add support for file attachments (PDF and images) to dashboard messages. Users can attach files when composing messages, view attachments inline in message bubbles, and click to open a full-size preview dialog.

## Problem Statement

Currently, messages in `/dashboard/[idUser]/[idNote]` support text-only content. Users need to share documents and images within their notes but have no way to attach files.

## Goals

- Users can attach PDF or image files when composing a message
- Attachments appear as clickable elements in message bubbles
- Clicking an attachment opens a preview dialog (image or PDF viewer)
- File metadata (name, size, MIME type) is preserved and displayed
- Files are stored securely with ownership validation

## Non-Goals

- Multiple attachments per message (v1 is one file per message)
- Video/audio support
- External storage (S3/R2) — filesystem is sufficient for v1
- File management UI (delete, rename) — can delete by deleting the message
- Image thumbnails or compression
- Drag-and-drop upload (v1 uses file input)

---

## Feature Specification

### User Stories

- As a user, I want to attach a PDF document to a message so I can share reference materials
- As a user, I want to attach an image to a message so I can share visual information
- As a user, I want to click an attachment in a message to view it full-size
- As a user, I want to see the filename and file size of attachments

### Acceptance Criteria

- [ ] Composer has a file input button (paperclip icon)
- [ ] Selecting a file shows preview in composer before sending
- [ ] POST creates message with file, stores file to disk, saves metadata to DB
- [ ] Message bubbles show attachment card with icon, filename, size
- [ ] Clicking attachment opens preview dialog
- [ ] Image attachments display in `<img>` in dialog
- [ ] PDF attachments display in `<iframe>` in dialog
- [ ] File size limit enforced (10MB)
- [ ] MIME type validation (image/*, application/pdf only)
- [ ] Files stored with ownership isolation (user can only access their own files)
- [ ] GET /api/files/:id endpoint serves files with proper headers

---

## Technical Design

### Architecture Overview

Files are stored on filesystem in `static/uploads/:userId/:noteId/:filename`. Schema adds attachment columns to `note_items` table (inline approach — simpler than separate table for 1:1 relationship).

**Storage decision:** Filesystem over DB BLOB (simpler queries, easier debugging) and over S3 (no new dependency, no billing). Max file size 10MB keeps disk usage reasonable.

**Schema decision:** Inline columns in `note_items` over separate `attachments` table. Rationale: 1:1 relationship (one attachment per message), fewer joins, simpler queries. `ponytail:` If we later need multiple attachments per message, migrate to separate table with `note_item_id` FK.

### Codebase Context

- Existing patterns: POST to `/api/notes/[noteId]/items` with JSON body, ownership via `getOwnedNote`
- Multipart handling: SvelteKit's `request.formData()` for file uploads
- File serving: New endpoint `/api/files/[id]` with ownership check
- Dialog: shadcn-svelte Dialog component already imported in page

### Data Model

**Migration: `0009_attachments.sql`**

```sql
ALTER TABLE note_items
  ADD COLUMN attachment_filename VARCHAR(255),
  ADD COLUMN attachment_mime_type VARCHAR(100),
  ADD COLUMN attachment_size INT,
  ADD COLUMN attachment_path VARCHAR(512);
```

All nullable — text-only messages have NULL attachments.

**Schema update:**

```ts
export const noteItems = mysqlTable('note_items', {
  id: int('id').autoincrement().primaryKey(),
  noteId: int('note_id').notNull(),
  content: text('content').notNull(), // empty string if attachment-only
  attachmentFilename: varchar('attachment_filename', { length: 255 }),
  attachmentMimeType: varchar('attachment_mime_type', { length: 100 }),
  attachmentSize: int('attachment_size'),
  attachmentPath: varchar('attachment_path', { length: 512 }),
  createdAt: timestamp('created_at').defaultNow().notNull()
});
```

### API Changes

**POST /api/notes/[noteId]/items** — handle multipart form data

Request:
```
Content-Type: multipart/form-data

content: string (optional, can be empty for attachment-only)
file: File (optional)
```

Response (unchanged):
```json
{ "item": { ...NoteItem } }
```

Logic:
1. Parse `request.formData()`
2. Validate file: MIME in `['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']`, size <= 10MB
3. Generate safe filename: `${Date.now()}-${crypto.randomUUID()}.${ext}`
4. Create dir: `static/uploads/${note.userId}/${noteId}/`
5. Write file with `fs.writeFile`
6. Insert `note_items` row with attachment metadata
7. Store relative path: `uploads/${note.userId}/${noteId}/${filename}` (served as static asset)

**GET /api/files/[id]** — serve file with ownership check

`ponytail:` Simplified approach — files are served as static assets from `/uploads/:userId/:noteId/:filename`. No separate endpoint needed. SvelteKit serves `static/` directory automatically. Security: file path includes `userId`, and message ownership is already validated on page load.

**Alternative (if static serving is problematic):** Dedicated endpoint with streaming:

```ts
export const GET: RequestHandler = async ({ locals, params }) => {
  const itemId = Number(params.id);
  const [item] = await db.select().from(noteItems).where(eq(noteItems.id, itemId));
  if (!item?.attachmentPath) throw error(404);
  
  const note = await getOwnedNote(locals, item.noteId);
  
  const file = await fs.readFile(`static/${item.attachmentPath}`);
  return new Response(file, {
    headers: {
      'Content-Type': item.attachmentMimeType,
      'Content-Disposition': `inline; filename="${item.attachmentFilename}"`
    }
  });
};
```

Use static serving unless we need per-request access control.

### UI Changes

**Composer (`src/routes/dashboard/[idUser]/[idNote]/+page.svelte`)**

Add file input:
- Button with paperclip icon next to textarea
- `<input type="file" accept="image/*,application/pdf" hidden bind:this={fileInput}>`
- Click button → `fileInput.click()`
- On file select, show preview card with filename, size, remove button
- On submit, use `FormData` instead of JSON if file present

**Message bubble rendering**

Check `item.attachmentFilename`:
- If present, render attachment card:
  - Icon: 📄 for PDF, 🖼️ for images
  - Filename (truncate if long)
  - File size (formatted: KB/MB)
  - Clickable area
- If `item.content` also present, render text above attachment

**Preview dialog**

- shadcn Dialog component
- Open on attachment click
- Content based on MIME:
  - Images: `<img src="/{attachmentPath}" alt={filename} class="max-h-[80vh] max-w-full">`
  - PDF: `<iframe src="/{attachmentPath}" class="w-full h-[80vh]">`
- Close button in dialog header
- Filename displayed in dialog title

---

## Implementation Plan

### Phase 1: Schema & Backend

**Depends on:** Nothing
**Parallelizable:** No

| Task | Agent              | Files                                           | Description                                       |
| ---- | ------------------ | ----------------------------------------------- | ------------------------------------------------- |
| 1.1  | Backend Developer  | `db/migrations/0009_attachments.sql`            | Create migration to add attachment columns        |
| 1.2  | Backend Developer  | `src/lib/server/db/schema.ts`                   | Update `noteItems` schema with attachment fields  |
| 1.3  | Backend Developer  | `db/migrate.ts`                                 | Run migration (manual step)                       |
| 1.4  | Backend Developer  | `src/routes/api/notes/[noteId]/items/+server.ts`| Handle multipart upload, save file, insert record |

**Sub-Agent Guidance:**
- Task 1.4 is atomic — multipart parsing, validation, file write, and DB insert in one handler

### Phase 2: UI Components

**Depends on:** Phase 1 (needs schema types)
**Parallelizable:** No (all touch same page file)

| Task | Agent               | Files                                                 | Description                            |
| ---- | ------------------- | ----------------------------------------------------- | -------------------------------------- |
| 2.1  | Frontend Developer  | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Add file input button to composer      |
| 2.2  | Frontend Developer  | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Show file preview in composer          |
| 2.3  | Frontend Developer  | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Render attachment cards in bubbles     |
| 2.4  | Frontend Developer  | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Add preview dialog                     |
| 2.5  | Frontend Developer  | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Update submit to use FormData if file  |

**Sub-Agent Guidance:**
- Tasks 2.1–2.5 must be sequential (all modify same component, complex state dependencies)

### Phase 3: Security & Edge Cases

**Depends on:** Phase 1
**Parallelizable:** Yes

| Task | Agent              | Files                                                  | Description                              |
| ---- | ------------------ | ------------------------------------------------------ | ---------------------------------------- |
| 3.1  | Backend Developer  | `src/routes/api/notes/[noteId]/items/+server.ts`       | Add MIME validation, size limit checks   |
| 3.2  | Backend Developer  | `.gitignore`                                           | Add `static/uploads/` to gitignore       |

### Phase 4: Review & Documentation

**Depends on:** All implementation phases
**Parallelizable:** No

| Task | Agent        | Description                                                       |
| ---- | ------------ | ----------------------------------------------------------------- |
| 4.1  | Reviewer     | Verify file upload flow, ownership checks, preview dialogs        |
| 4.2  | Security     | Review file validation, path traversal risks, MIME type spoofing  |
| 4.3  | Documentation| Update README if needed (optional — feature is self-explanatory)  |

---

## Risks & Mitigations

| Risk                                  | Impact | Likelihood | Mitigation                                                    |
| ------------------------------------- | ------ | ---------- | ------------------------------------------------------------- |
| Path traversal via filename           | High   | Medium     | Generate UUID-based filenames, never trust user input        |
| MIME type spoofing (exe as image)     | High   | Low        | Validate file extension matches MIME, use allowlist           |
| Disk space exhaustion                 | Medium | Low        | 10MB limit per file, monitor `static/uploads/` size          |
| Static file serving exposes all files | Medium | Medium     | Files namespaced by userId — ownership checked at page load   |
| PDF preview blocked by CORS           | Low    | Low        | Same-origin files, no CORS issue expected                     |

## Rollback Strategy

1. Revert migration: `ALTER TABLE note_items DROP COLUMN attachment_filename, attachment_mime_type, attachment_size, attachment_path;`
2. Delete `static/uploads/` directory
3. Revert API and UI changes via git
4. No data loss — text messages unaffected

---

## Security Considerations

**File validation:**
- MIME allowlist: `['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']`
- Extension validation: extract from filename, cross-check with MIME
- Magic number check: Read first bytes to verify file signature (optional — `ponytail:` add if MIME spoofing becomes issue)

**Storage isolation:**
- Files stored in `static/uploads/:userId/:noteId/`
- SvelteKit serves `static/` directory, but path includes userId
- Ownership validated on note access (page load checks `getOwnedNote`)
- `ponytail:` If we need stricter per-file access control, switch to dedicated `/api/files/:id` endpoint

**Size limits:**
- 10MB hard limit (configurable constant)
- Check before writing to disk

**Filename safety:**
- Never use user-provided filename directly
- Generate: `${Date.now()}-${crypto.randomUUID()}.${ext}`
- Store original filename in DB for display only

---

## Version History

| Version | Date       | Summary                          |
| ------- | ---------- | -------------------------------- |
| v1.0.0  | 2026-08-02 | Initial draft — attachment support |
