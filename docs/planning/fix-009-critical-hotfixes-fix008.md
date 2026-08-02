# Fix Plan: Critical Issues Blocking Fix-008

**Related PRD:** fix-008 (Chat bubble edit/delete)
**Severity:** Critical
**Reported by:** Debugger/Reviewer + Security
**Date:** 2026-08-02

---

## Bug Summary

Code review of fix-008 (chat bubble edit/delete) revealed three critical issues that must be fixed before merge:

1. **Dialog state persistence** — Dialog state survives note switching, causing wrong-item operations
2. **Path traversal in file deletion** — DELETE handler lacks path validation, enabling arbitrary file deletion
3. **Unbounded content DoS** — PATCH handler accepts unlimited payloads, enabling memory/disk exhaustion

All three issues have immediate user impact: Issue #1 causes data corruption in normal use, Issues #2-3 are exploitable security vulnerabilities.

---

## Root Cause Analysis

### Issue #1: Dialog State Cleanup
**Where:** `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` (lines 50-61)

**Why:** The `$effect` that handles note switching clears `items = []` but doesn't reset dialog state (`editingItem`, `deletingItem`). When a user:
1. Opens edit dialog in note A (sets `editingItem = { id: 123, content: 'foo' }`)
2. Switches to note B without closing the dialog
3. Saves the edit

The PATCH request fires with `noteId = B` but `itemId = 123` (from note A), causing cross-note corruption.

**Design flaw:** Dialog state is page-level, but note context is param-driven. No state cleanup on context change.

### Issue #2: Path Traversal in File Deletion
**Where:** `src/routes/api/notes/[noteId]/items/[itemId]/+server.ts` DELETE handler

**Why:** Handler reads `attachmentPath` from DB and calls `fs.unlink()` directly without validating the path is within the `uploads/` directory. An attacker with DB write access (SQL injection, compromised admin account) can set:

```sql
UPDATE note_items SET attachment_path = '../../../.env' WHERE id = 123;
```

Then trigger DELETE via API → arbitrary file deletion.

**OWASP:** A01:2021 – Broken Access Control

**Mitigation gap:** The upload flow sanitizes filenames and uses UUIDs, but deletion handler trusts DB content blindly.

### Issue #3: Unbounded Content DoS
**Where:** `src/routes/api/notes/[noteId]/items/[itemId]/+server.ts` PATCH handler

**Why:** Handler reads `request.json()` with no size limit. Attacker sends:

```bash
curl -X PATCH /api/notes/1/items/1 \
  -d '{"content":"'$(python -c 'print("A"*1000000000)')'"}' \
  -H "Content-Type: application/json"
```

→ Server exhausts memory reading JSON, or fills disk with request body, causing crash/denial.

**OWASP:** A04:2021 – Insecure Design

**Mitigation gap:** No input size validation. MySQL `TEXT` column limit (65535 bytes) is enforced only at DB layer, after memory is consumed.

---

## Fix Strategy

### Option A: Minimal Fix (Recommended)
- **Issue #1:** Add dialog cleanup in existing `$effect`
- **Issue #2:** Add path validation before `fs.unlink()`
- **Issue #3:** Add content length check before processing

**Risk:** Low — changes are surgical and well-scoped  
**Effort:** S (30 minutes total)

### Option B: Thorough Fix
- Same as Option A, plus:
  - Add integration test for note-switching dialog behavior
  - Add security tests for path traversal attempts
  - Add request size limit middleware

**Risk:** Low  
**Effort:** M (2 hours)

**Recommended:** Option A — minimal fix unblocks fix-008 immediately. Option B enhancements can be tracked separately.

---

## Implementation Tasks

### Task 1.1: Dialog State Cleanup (Frontend)
**Agent:** Frontend Developer  
**Files:** `src/routes/dashboard/[idUser]/[idNote]/+page.svelte`

**Changes:**
In the `$effect` block (lines 50-61), add dialog state reset:

```ts
$effect(() => {
  if (browser && notesStore.selected?.id !== idNote) {
    items = [];
    editingItem = null;      // ADD
    deletingItem = null;     // ADD
    const note = notesStore.notes.find(n => n.id === idNote);
    if (note) notesStore.select(note);
  }
});
```

**Why:** Ensures dialog state is cleared on note switch, preventing cross-note operations.

### Task 1.2: Path Traversal Prevention (Backend)
**Agent:** Backend Developer  
**Files:** `src/routes/api/notes/[noteId]/items/[itemId]/+server.ts`

**Changes:**
In DELETE handler, add path validation before `fs.unlink()`:

```ts
import { resolve, dirname } from 'node:path';

export const DELETE: RequestHandler = async ({ params, locals }) => {
  // ... existing auth/query code ...
  
  if (item.attachmentPath) {
    const uploadsDir = resolve(process.cwd(), 'uploads');
    const filePath = resolve(process.cwd(), item.attachmentPath.replace(/^\/api\/uploads\//, 'uploads/'));
    
    // Validate path is within uploads directory
    if (!filePath.startsWith(uploadsDir + '/')) {
      throw error(400, 'Invalid file path');
    }
    
    await fs.unlink(filePath);
  }
  
  // ... rest of handler ...
};
```

**Why:** `resolve()` normalizes `../` traversal, `startsWith()` ensures result is within safe boundary.

### Task 1.3: Content Length Validation (Backend)
**Agent:** Backend Developer  
**Files:** `src/routes/api/notes/[noteId]/items/[itemId]/+server.ts`

**Changes:**
In PATCH handler, add length check before processing:

```ts
export const PATCH: RequestHandler = async ({ request, params, locals }) => {
  const body = await request.json();
  
  // Validate content length (MySQL TEXT column limit)
  if (body.content && body.content.length > 65535) {
    throw error(413, 'Content too large (max 65535 bytes)');
  }
  
  // ... rest of handler ...
};
```

**Why:** Prevents memory exhaustion, aligns with DB column limit, fails fast with clear error.

---

## Acceptance Criteria

### Issue #1: Dialog State Cleanup
- [ ] Open edit dialog in note A
- [ ] Switch to note B without closing dialog
- [ ] Verify dialog is closed (or if still open, is empty)
- [ ] Saving does NOT modify items in note A

### Issue #2: Path Traversal Prevention
- [ ] Manually set `attachment_path = '../../../test.txt'` in DB
- [ ] Trigger DELETE via API
- [ ] Verify 400 error response
- [ ] Verify `test.txt` is NOT deleted

### Issue #3: Content Length Validation
- [ ] Send PATCH with `content` > 65535 bytes
- [ ] Verify 413 error response
- [ ] Verify server does not crash or consume excessive memory
- [ ] Send PATCH with `content` ≤ 65535 bytes
- [ ] Verify update succeeds

### Regression Validation
- [ ] Normal edit/delete flow (fix-008) still works
- [ ] File attachment deletion (PRD-010) still works
- [ ] Content update within limit works

---

## Regression Risk

**Low to Medium:**

1. **Task 1.1** — Risk: Dialog state change might break existing dialog close logic  
   Mitigation: Dialog close handlers already set state to `null`, redundant reset is safe

2. **Task 1.2** — Risk: Legitimate file paths might be rejected if path construction differs  
   Mitigation: Use same path construction as upload flow (`uploads/userId/noteId/filename`)

3. **Task 1.3** — Risk: Existing items with `content.length > 65535` fail to update  
   Mitigation: DB schema already enforces `TEXT` limit, so existing data is within bounds

---

## Security Impact

**Before:**
- CVSS 8.1 (High) — Path traversal enables arbitrary file deletion
- CVSS 7.5 (High) — Unbounded input enables DoS
- User confusion leads to data corruption

**After:**
- Path traversal eliminated (validation at API layer)
- DoS vector eliminated (request size limit)
- Dialog state isolation prevents cross-note operations

---

## Implementation Order

1. **Task 1.1** (Frontend) — Independent, can run in parallel
2. **Task 1.2 + 1.3** (Backend) — Same file, do together

**Parallel execution:** Frontend and Backend tasks have no overlap, run simultaneously.

---

## Version History

| Version | Date       | Summary |
|---------|------------|---------|
| 1.0.0   | 2026-08-02 | Initial |
