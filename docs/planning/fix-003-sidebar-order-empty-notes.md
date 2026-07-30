# Fix Plan: Sidebar order + empty notes diagnosis

**Related PRD:** PRD-001 (notes), PRD-006 (sidebar-08)
**Severity:** Low (cosmetic reorder) / Medium (empty notes UX)
**Date:** 2026-07-28

## Part A — Reorder sidebar (simple, confirmed)

**File to MODIFY:** `src/lib/components/app-sidebar.svelte` (lines 180–184)

Swap the two blocks inside `<Sidebar.Content>` so Notes renders above Platform:

```svelte
<Sidebar.Content>
	<NavNotes />
	<NavMain items={data.navMain} />
	<NavSecondary items={data.navSecondary} class="mt-auto" />
</Sidebar.Content>
```

No other file touched. No behavior change.

## Part B — Empty notes diagnosis (DONE)

### Diagnostic command (already run)
```bash
bun -e "import('mysql2/promise').then(async ({createPool})=>{...})"   # see /tmp/diag*.mjs
# SELECT COUNT(*) FROM notes;  -> 5
# SELECT id,email FROM users;  -> id=1 demo@ohmynotes.dev, id=2 admin@admin
# SELECT id,user_id,title FROM notes; -> all 5 rows have user_id=2
```

### Result
- `notes` count = **5** (NOT empty — static analysis was wrong).
- All 5 notes belong to `user_id = 2` (`admin@admin`).
- Demo user `demo@ohmynotes.dev` = `id = 1` owns **0** notes.

### Root cause (hypothesis for reviewer)
Per-user scoping in `src/routes/api/notes/+server.ts` (`WHERE user_id = locals.user.id`) is **correct**. The "empty" symptom occurs because the logged-in user is almost certainly `demo@ohmynotes.dev` (id 1), which has no notes. The seed (`db/seeds/001_users.sql`) inserts users but **no notes**, so the demo account starts empty by design.

### Decision (per plan rule: count > 0 → do NOT seed)
Do **not** blindly seed. The code path is working. Two options for the reviewer:

- **Option 1 (recommended, minimal):** Add `db/seeds/002_notes.sql` inserting 2–3 sample notes for `user_id = 1` (demo) so the feature is visibly working on first login, then run `bun db/seed.ts` (idempotent via `INSERT IGNORE` if given explicit ids / unique key). This makes the demo account non-empty.
- **Option 2:** Leave as-is and document that notes are per-user; the demo account simply has none yet, and the user should log in as `admin@admin` (id 2) to see the 5 existing notes, or create one via the "+" button.

### Files the reviewer may touch (conditional)
- `db/seeds/002_notes.sql` (new) — only if Option 1 chosen.
- No app code change required for Part B.

## Acceptance Criteria
- [ ] Part A: Notes group appears above Platform group in sidebar.
- [ ] Part B: Reviewer confirms whether to seed demo notes (Option 1) or document (Option 2); no silent seeding.
- [ ] No regressions in `GET /api/notes` scoping.

## Regression Risk
Part A: none (pure reorder). Part B: seeding demo notes is additive only; no risk to existing user_id=2 notes.
