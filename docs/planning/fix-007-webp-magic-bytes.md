# Fix Plan: WebP magic byte validation accepts RIFF-spoofed files

**Related PRD:** PRD-010 (file attachments) / Fix-006 (magic byte validation)
**Severity:** Medium (MIME spoofing of `image/webp` by AVI/WAV — same attack class as Fix-006)
**Reported by:** Reviewer (final review)
**Date:** 2026-08-02

## Bug Summary

`MAGIC_BYTES['image/webp']` checks only the RIFF header (bytes 0-3: `52 49 46 46`). AVI and WAV files also begin with RIFF, so an attacker can upload a malicious `.avi` with `Content-Type: image/webp` and pass validation. The file is served with `image/webp` Content-Type from the attachment endpoint, enabling XSS-style content sniffing attacks.

## Root Cause Analysis

WebP's real signature is RIFF at bytes 0-3 **AND** `WEBP` at bytes 8-11. The map entry hardcodes only the RIFF prefix; `validateMagicBytes()` does prefix matching, so bytes 4+ are never checked.

## Fix Strategy

**Option 2: Special-case `image/webp` in `validateMagicBytes()`.**

- Option 1 (full 12-byte map signature with literal zeros for bytes 4-7) is **wrong** — bytes 4-7 are the RIFF chunk size, arbitrary per file; hardcoded zeros would reject valid WebP files.
- Correct approach: when `declaredType === 'image/webp'`, require `length >= 12` and check bytes 0-3 == RIFF AND bytes 8-11 == WEBP.

## Implementation Tasks

| Task | Agent           | Files                                                          | Description                                                            |
| ---- | --------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1    | Backend Developer | `src/routes/api/notes/[noteId]/items/+server.ts` | In `validateMagicBytes()`, branch on `declaredType === 'image/webp'` before the generic prefix loop: require `bytes.length >= 12 && bytes[0..3] === RIFF && bytes[8..11] === WEBP`. Keep `image/webp` out of the generic `MAGIC_BYTES` map (or leave the entry, since the special case returns first). |

## Acceptance Criteria

- [ ] Uploading a RIFF-based AVI/WAV with `Content-Type: image/webp` → HTTP 400 (`File content does not match declared type`)
- [ ] Uploading a valid WebP (real `RIFF....WEBP` header) → succeeds
- [ ] Existing PNG/JPEG/GIF/PDF validation unchanged

## Regression Risk

Low — one branch added inside `validateMagicBytes()`; other MIME types take the existing path unchanged.

## Verify

```bash
# craft minimal RIFF (AVI-like) header, declare image/webp → expect 400
printf 'RIFF\x00\x00\x00\x00AVI ' > /tmp/fake.webp
curl -F "content=" -F "file=@/tmp/fake.webp;type=image/webp" -b <session> http://localhost:5173/api/notes/<id>/items
# real 1x1 WebP → expect 200 (existing test PNG pattern from Fix-006)
```
