# Fix Plan: Security Issues in File Attachments

**Related PRD:** PRD-010
**Severity:** Critical
**Reported by:** Security audit
**Date:** 2026-08-02

---

## Bug Summary

File attachment implementation (PRD-010) has 7 security vulnerabilities ranging from CVSS 10.0 (public file access) to CVSS 5.3 (memory leak). Most critical: files in `static/uploads/` are publicly accessible without authentication, enabling complete data breach.

---

## Root Cause Analysis

1. **Static directory exposure:** SvelteKit serves `static/` publicly — any path `/uploads/:userId/:noteId/:uuid.pdf` is accessible without login
2. **Client trust:** Validation relies on `Content-Type` header (client-controlled)
3. **No CSRF protection:** Upload endpoint lacks origin validation
4. **No quotas:** Unlimited uploads per user
5. **Unsafe filename handling:** Raw `file.name` stored in DB (mitigated by Svelte escaping, but fragile)
6. **Memory leak:** `URL.createObjectURL()` never revoked
7. **Missing security headers:** No CSP or X-Content-Type-Options

---

## Fix Strategy

### Phase 1: Move files outside static + authenticated endpoint (CRITICAL)
**Fixes:** Issue #1 (CVSS 10.0)
**Complexity:** Medium
**Effort:** M
**Files:**
- `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` (new)
- `src/routes/api/notes/[noteId]/items/+server.ts` (modify upload path)
- `.gitignore` (update path)

**Changes:**
1. Change upload dir from `static/uploads/` to `uploads/` (outside static)
2. Create authenticated GET endpoint at `/api/uploads/[userId]/[noteId]/[filename]/+server.ts`:
   - Extract userId, noteId, filename from params
   - Query `note_items` to verify attachment exists with matching path
   - Check ownership via `getOwnedNote(locals, noteId)`
   - Stream file from `uploads/` with proper headers
   - Set `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline';` for SVG
   - Set `Content-Disposition: attachment` for non-images (force download)
3. Update POST handler to write to `uploads/` instead of `static/uploads/`
4. Update DB path to `/api/uploads/${userId}/${noteId}/${filename}` instead of `/uploads/...`

### Phase 2: Magic byte validation + CSRF protection (CRITICAL)
**Fixes:** Issue #2 (CVSS 9.8), Issue #4 (CVSS 7.1)
**Complexity:** Simple
**Effort:** S
**Files:**
- `src/routes/api/notes/[noteId]/items/+server.ts` (add validation)
- `src/hooks.server.ts` (add CSRF check)

**Changes:**
1. Add magic byte validator function in `+server.ts`:
```ts
const MAGIC = {
  png: [0x89, 0x50, 0x4e, 0x47],
  jpg: [0xff, 0xd8, 0xff],
  gif: [0x47, 0x49, 0x46],
  webp: [0x52, 0x49, 0x46, 0x46], // + 'WEBP' at offset 8
  pdf: [0x25, 0x50, 0x44, 0x46]
};
```
2. Before writing file, read first 16 bytes and validate against MIME type
3. In `hooks.server.ts`, add CSRF check for non-GET requests:
```ts
if (event.request.method !== 'GET') {
  const origin = event.request.headers.get('origin');
  const host = event.request.headers.get('host');
  if (origin && !origin.includes(host)) {
    throw error(403, 'CSRF');
  }
}
```

### Phase 3: XSS hardening (HIGH)
**Fixes:** Issue #3 (CVSS 8.8)
**Complexity:** Simple
**Effort:** S
**Files:**
- `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` (already created in Phase 1)

**Changes:**
1. Add security headers in GET response (already specified in Phase 1):
   - `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline';` (blocks script execution in SVG)
   - `X-Content-Type-Options: nosniff`
2. Force download for PDFs: `Content-Disposition: attachment; filename="..."` (prevents inline rendering in some contexts)

### Phase 4: DoS protection + filename sanitization (MEDIUM)
**Fixes:** Issue #5 (CVSS 7.4), Issue #6 (CVSS 7.5)
**Complexity:** Simple
**Effort:** S
**Files:**
- `src/routes/api/notes/[noteId]/items/+server.ts` (add quota check, sanitize filename)

**Changes:**
1. Before upload, query total storage used by user:
```ts
const QUOTA = 100 * 1024 * 1024; // 100MB per user
const [{ total }] = await db.select({ total: sql`COALESCE(SUM(attachment_size), 0)` })
  .from(noteItems)
  .innerJoin(notes, eq(notes.id, noteItems.noteId))
  .where(eq(notes.userId, locals.user.id));
if (total + file.size > QUOTA) throw error(413, 'Storage quota exceeded');
```
2. Sanitize filename before storing:
```ts
const sanitized = file.name.replace(/[<>"'&]/g, '_').slice(0, 255);
```

### Phase 5: Memory leak fix (LOW)
**Fixes:** Issue #7 (CVSS 5.3)
**Complexity:** Trivial
**Effort:** XS
**Files:**
- `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` (add cleanup)

**Changes:**
1. Track object URL in reactive state:
```ts
let previewUrl = $state<string | null>(null);
$effect(() => {
  if (selectedFile) {
    previewUrl = URL.createObjectURL(selectedFile);
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  }
  previewUrl = null;
});
```
2. Use `previewUrl` in img src instead of inline `URL.createObjectURL()`

---

## Implementation Tasks

### Phase 1: Move files outside static (CRITICAL — do first)
| Task | Agent             | Files                                                       | Description                                    |
| ---- | ----------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| 1.1  | Backend Developer | `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` | Create authenticated file serving endpoint     |
| 1.2  | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts`            | Change upload path to `uploads/`, update DB path |
| 1.3  | Backend Developer | `.gitignore`                                                | Change `static/uploads/` to `uploads/`          |

### Phase 2: Magic bytes + CSRF (CRITICAL)
| Task | Agent             | Files                                                | Description                    |
| ---- | ----------------- | ---------------------------------------------------- | ------------------------------ |
| 2.1  | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts`     | Add magic byte validation      |
| 2.2  | Backend Developer | `src/hooks.server.ts`                                | Add CSRF origin check          |

### Phase 3: XSS hardening (HIGH)
| Task | Agent             | Files                                                       | Description              |
| ---- | ----------------- | ----------------------------------------------------------- | ------------------------ |
| 3.1  | Backend Developer | `src/routes/api/uploads/[userId]/[noteId]/[filename]/+server.ts` | Add CSP + nosniff headers |

### Phase 4: DoS + filename sanitization (MEDIUM)
| Task | Agent             | Files                                                | Description                  |
| ---- | ----------------- | ---------------------------------------------------- | ---------------------------- |
| 4.1  | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts`     | Add storage quota check      |
| 4.2  | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts`     | Sanitize filename before save |

### Phase 5: Memory leak (LOW)
| Task | Agent              | Files                                                | Description                |
| ---- | ------------------ | ---------------------------------------------------- | -------------------------- |
| 5.1  | Frontend Developer | `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Revoke object URLs on cleanup |

### Phase 6: Review (REQUIRED)
| Task | Agent    | Description                                               |
| ---- | -------- | --------------------------------------------------------- |
| 6.1  | Reviewer | Verify all fixes, test with malicious payloads           |
| 6.2  | Security | Re-audit file upload flow, check for bypass vectors      |

---

## Acceptance Criteria

- [ ] Files in `uploads/` directory are NOT accessible via direct URL
- [ ] `/api/uploads/:userId/:noteId/:filename` returns 401 for unauthenticated users
- [ ] `/api/uploads/:userId/:noteId/:filename` returns 404 for files not owned by user
- [ ] Uploading `.exe` with `Content-Type: image/png` is rejected (magic byte mismatch)
- [ ] Uploading SVG with `<script>` tag does not execute JavaScript when viewed
- [ ] Cross-origin POST to upload endpoint is rejected (403 CSRF)
- [ ] User cannot exceed 100MB storage quota
- [ ] Filename `<script>alert(1)</script>.png` is sanitized to `_script_alert_1___script_.png`
- [ ] Selecting 100 files in rapid succession does not crash browser (memory leak fixed)
- [ ] CSP and X-Content-Type-Options headers present in file responses

---

## Regression Risk

**Low** — Changes are additive (new endpoint) + validation improvements. Existing text-only messages unaffected. File attachments will require code update to use new API path, but old attachments can be migrated or left as broken links (acceptable for v1 since feature just launched).

**Migration note:** Existing attachments stored in `static/uploads/` with path `/uploads/...` will break. Options:
1. Manual migration: Move files from `static/uploads/` to `uploads/`, update DB paths to `/api/uploads/...`
2. Accept breakage (feature is new, minimal data)

Recommend option 2 if production has <10 attachments, option 1 otherwise.

---

## Version History

| Version | Date       | Summary          |
| ------- | ---------- | ---------------- |
| v1.0.0  | 2026-08-02 | Initial fix plan |
