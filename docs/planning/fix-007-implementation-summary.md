# Fix-007 Implementation Summary

**Scope:** Medium-risk security fix (MIME spoofing gap)

## Files to modify

- `src/routes/api/notes/[noteId]/items/+server.ts` — add WebP-specific validation branch in `validateMagicBytes()` function (around line 60)

## Change

Inside `validateMagicBytes()`, before the generic signature loop:

```ts
function validateMagicBytes(buffer: ArrayBuffer, declaredType: string): boolean {
	// Special case: WebP requires RIFF at 0-3 AND 'WEBP' at 8-11
	if (declaredType === 'image/webp') {
		const bytes = new Uint8Array(buffer);
		if (bytes.length < 12) return false;
		const riff = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
		const webp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
		return riff && webp;
	}

	// Generic prefix matching for other types
	const signatures = MAGIC_BYTES.get(declaredType);
	// ... existing logic
}
```

## Agent

Backend Developer

## Acceptance

- Upload RIFF-based AVI with `Content-Type: image/webp` → 400 "File content does not match declared type"
- Upload valid WebP → 200 success
- Other MIME types (PNG/JPEG/GIF/PDF) unchanged

## Complexity

Trivial (6-line branch)
