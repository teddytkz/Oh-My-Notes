# Fix Plan: Vertical Separator renders at full header height

**Related PRD:** — (none)
**Severity:** Low
**Reported by:** Reviewer
**Date:** 2026-07-27

## Bug Summary

In `src/routes/dashboard/+page.svelte`, the vertical `Separator` in the header renders at ~64px (full header height) instead of 16px. The base class `data-[orientation=vertical]:h-full` (specificity 0,2,0) beats the dashboard's plain `h-4` (0,1,0), so `height:100%` wins.

## Root Cause Analysis

CSS specificity: attribute+class selector in `separator.svelte` outranks the single-class utility. Confirmed via generated CSS.

## Fix Strategy

### Option A: Minimal Fix (recommended)

- File: `src/routes/dashboard/+page.svelte`
- Change the Separator class to match the base rule's specificity so source order (via `cn()`) wins.
- Risk: None. Effort: S

**Recommended:** Option A — single-line, no new deps, matches reference `sidebar-07` page.

## Implementation Tasks

| Task | Agent   | Files                              | Description                                                                 |
| ---- | ------- | ---------------------------------- | --------------------------------------------------------------------------- |
| 1    | Frontend Developer | `src/routes/dashboard/+page.svelte` | Replace `class="mr-2 h-4"` with `class="mr-2 data-[orientation=vertical]:h-4"` on the vertical Separator (line 22). |

## Exact Change

- Old: `<Separator orientation="vertical" class="mr-2 h-4" />`
- New: `<Separator orientation="vertical" class="mr-2 data-[orientation=vertical]:h-4" />`

## Acceptance Criteria

- [ ] `bun run check` passes
- [ ] `bun run build` passes
- [ ] Vertical divider renders at 16px (not full header height)

## Regression Risk

None — change is scoped to one class attribute; `sidebar-07` already uses the same pattern.
