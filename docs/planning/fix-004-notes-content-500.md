# Fix Plan: GET /api/notes → 500 (MariaDB 1064) + POST broken on live DB

**Related PRD:** PRD-001 (notes), PRD-002 (note_items)
**Severity:** High (core feature unusable on live DB)
**Reported by:** User (live 500) + diagnosis
**Date:** 2026-07-28

## Bug Summary

`GET /api/notes` returns HTTP 500 with MariaDB error 1064 near `? order by notes.updated_at desc`.
Root cause is **schema drift**: the live `notes` table has no `content` column, but `schema.ts` and migration `0002_notes.sql` define it. The rendered `SELECT` includes `content`, so MariaDB throws "unknown column". `POST /api/notes` also inserts `content` and is therefore broken on live too.

Secondary correctness bug: the `itemCount` scalar subquery renders `${notes.id}` unqualified as `` `id` ``, which inside the subquery resolves to `note_items.id` → wrong counts. Not the crash, but must be fixed together.

## Root Cause Analysis

- `DESCRIBE notes` → `id, user_id, title, created_at, updated_at` — **no `content`**.
- `db/migrate.ts` applies `db/migrations/*.sql` once each, tracked in `_migrations`. The live DB is behind migrations (or `0002` was partially applied and recorded), so `content` was never created.
- Empirical test: full query without `content` runs OK; with `content` fails. Confirms crash = missing column.

## Fix Strategy

### Option A: Re-run migration runner (preferred)

- Action: `bun db/migrate.ts` (loads `.env` via `vite.config.ts` `loadEnv` injection; needs `DB_HOST/DB_NAME/DB_USER/DB_PASSWORD`).
- Risk: Low. Runner is idempotent — already-applied files are skipped via `_migrations`. If `0002` is NOT yet tracked, it applies `content` safely.
- Effort: S
- Caveat: If `0002` IS already tracked but the column is missing (partial apply), the runner skips it and the column stays missing → must fall back to Option B.

### Option B: Guarded ALTER (fallback)

- Action: `ALTER TABLE notes ADD COLUMN content TEXT NOT NULL DEFAULT '';` guarded so it no-ops if the column exists (e.g. `SELECT COUNT(*)` against `information_schema.columns`, or `try/catch` the ALTER).
- Risk: Low. `DEFAULT ''` matches `schema.ts`/migration `0002`.
- Effort: S

**Recommended:** Option A first; verify `content` now exists (`DESCRIBE notes`). If still missing, run Option B. Do NOT hand-write a new migration — `0002` already defines `content`; the issue is purely that it wasn't applied.

## Implementation Tasks

| Task | Agent            | Files / Action                                                                 | Description                                                                 |
| ---- | ---------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 1    | Backend Developer | `bun db/migrate.ts` (DB)                                                       | Apply pending migrations; verify `notes.content` now exists.                 |
| 1b   | Backend Developer | `ALTER TABLE notes ADD COLUMN content TEXT NOT NULL DEFAULT '';` (DB, guarded) | Fallback only if Task 1 did not create the column.                           |
| 2    | Backend Developer | `src/routes/api/notes/+server.ts` (GET only)                                   | Replace `getTableColumns` + scalar subquery with LEFT JOIN + GROUP BY + `count()`. |

### Task 2 — exact GET rewrite (no code written here, plan only)

Replace the GET `db.select(...)` block with:

```ts
db.select({
  id: notes.id,
  userId: notes.userId,
  title: notes.title,
  content: notes.content,
  createdAt: notes.createdAt,
  updatedAt: notes.updatedAt,
  itemCount: sql<number>`cast(count(${noteItems.id}) as unsigned)`
})
.from(notes)
.leftJoin(noteItems, eq(noteItems.noteId, notes.id))
.where(eq(notes.userId, locals.user.id))
.groupBy(notes.id)
.orderBy(desc(notes.updatedAt))
```

Keep the existing `return json({ notes: rows.map((r) => ({ ...r, itemCount: Number(r.itemCount) })) });` so response shape is unchanged. `getTableColumns` import becomes unused → remove it.

## Dependencies

- **Fix 1 (DB) MUST complete before Fix 2 end-to-end verification.** GET/POST both need `content` to exist; the rewritten GET still selects `content`.
- Task 2 (query rewrite) is independent of DB timing for editing the file, but its live verification depends on Fix 1.

## Acceptance Criteria

- [ ] `bun run check` is clean (no unused `getTableColumns` import, types pass).
- [ ] Live `DESCRIBE notes` shows `content text NOT NULL DEFAULT ''`.
- [ ] Live `GET /api/notes` returns 200 with `{ notes: [...] }`, each row has correct `itemCount` (verified against `SELECT COUNT(*) FROM note_items WHERE note_id = ?`).
- [ ] Live `POST /api/notes` succeeds (inserts `content`, returns created note).
- [ ] Frontend unchanged; response shape identical.

## Regression Risk

- `groupBy(notes.id)` + `leftJoin` changes the SQL plan; verify `itemCount` correctness on a note that has items vs. none (LEFT JOIN yields `count=0` correctly, not `null`).
- Removing `getTableColumns` — ensure no other usage in the file (only GET used it).

## Rollback

- DB: `ALTER TABLE notes DROP COLUMN content;` (only if Fix 1 added it and no data depends on it — currently no rows use it).
- Code: `git revert` the `+server.ts` change.
