# Fix-006 Implementation Summary

**For Orchestrator:** Security fix plan for file attachment vulnerabilities

---

## Scope

**Critical security fixes** — 7 vulnerabilities (CVSS 10.0 → 5.3) in PRD-010 file attachment implementation.

---

## Implementation Phases

### Phase 1: Move files outside static + authenticated endpoint (CRITICAL)
**Priority:** P0 — data breach vector
**Parallelizable:** No
**Agent:** Backend Developer
**Files:**
- `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` (create)
- `src/routes/api/notes/[noteId]/items/+server.ts` (modify)
- `.gitignore` (modify)

### Phase 2: Magic bytes + CSRF (CRITICAL)
**Priority:** P0 — malware upload + CSRF
**Parallelizable:** No (depends on Phase 1 types)
**Agent:** Backend Developer
**Files:**
- `src/routes/api/notes/[noteId]/items/+server.ts` (modify)
- `src/hooks.server.ts` (modify)

### Phase 3: XSS hardening (HIGH)
**Priority:** P1
**Parallelizable:** Yes (can merge with Phase 1)
**Agent:** Backend Developer
**Files:**
- `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` (modify)

### Phase 4: DoS + filename sanitization (MEDIUM)
**Priority:** P2
**Parallelizable:** Yes (separate from Phase 1-3)
**Agent:** Backend Developer
**Files:**
- `src/routes/api/notes/[noteId]/items/+server.ts` (modify)

### Phase 5: Memory leak (LOW)
**Priority:** P3
**Parallelizable:** Yes (frontend-only)
**Agent:** Frontend Developer
**Files:**
- `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` (modify)

### Phase 6: Review (REQUIRED)
**Priority:** P0
**Parallelizable:** No (depends on all phases)
**Agents:** Reviewer + Security

---

## Execution Order

**Sequential (critical path):**
1. Phase 1 (Backend Developer) — move files, create endpoint
2. Phase 2 (Backend Developer) — magic bytes + CSRF
3. Phase 6 (Reviewer + Security) — verify fixes

**Parallel (non-blocking):**
- Phase 3 can merge into Phase 1 (same file)
- Phase 4 can run alongside Phase 1-2 (same file, different functions)
- Phase 5 can run anytime (separate file)

**Recommended:** Backend Developer handles Phases 1-4 in sequence (all modify same upload handler), Frontend Developer handles Phase 5 in parallel, then Review.

---

## Migration Note

Existing attachments stored in `static/uploads/` will break after Phase 1. Options:
1. Manual migration script (move files + update DB paths)
2. Accept breakage (feature is new)

Recommend option 2 if <10 production attachments exist.

---

## Success Criteria

All acceptance criteria in `fix-006-file-attachment-security.md` must pass before marking complete.
