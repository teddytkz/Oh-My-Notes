# Fix Plan: Auto-scroll note view to newest item

**Related PRD:** PRD-002
**Severity:** Low
**Reported by:** User request
**Date:** 2026-07-29

## Bug Summary

When a note is selected or a new item is sent, the bubble list stays at its current scroll position instead of showing the newest message.

## Root Cause Analysis

No scroll-to-bottom behavior exists in the note pages. Selection and item creation only mutate `notesStore`; the scroll container is never targeted.

## Fix Strategy

### Recommended: Minimal DOM scroll in both note pages

- Files:
  - `src/routes/dashboard/[id]/notes/+page.svelte`
  - `src/routes/dashboard/[idUser]/[idNote]/+page.svelte`
- Risk: Low
- Effort: S

Use a tiny Svelte action or native `scrollTo({ top: scrollHeight, behavior: 'smooth' })` on the existing `.overflow-y-auto` container. Trigger after selection resolves and after `addItem()` succeeds.

## Implementation Tasks

| Task | Agent | Files | Description |
| ---- | ----- | ----- | ----------- |
| 1 | Frontend Developer | `src/routes/dashboard/[id]/notes/+page.svelte`, `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` | Add scroll-to-bottom on note selection and after sending a new item |

## Acceptance Criteria

- [ ] Selecting a note scrolls the bubble list to the bottom
- [ ] Sending a new message scrolls the bubble list to the bottom
- [ ] No new dependencies or abstractions added

## Regression Risk

Low. Change is isolated to UI scroll behavior in two page components.
