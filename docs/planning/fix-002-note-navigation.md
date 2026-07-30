# Fix Plan: Clicking a sidebar note does not navigate to the notes page

**Related PRD:** PRD-001 (notes), PRD-002 (note items)
**Severity:** Medium
**Reported by:** User (self-diagnosed)
**Date:** 2026-07-28

## Bug Summary

The notes page lives at `/dashboard/[id]/notes` and is the only route that mounts the right-hand chat panel (content + input). Clicking a note in the shared sidebar (`src/lib/components/nav-main.svelte`) only calls `notesStore.select(note)`, updating client state but never navigating. On any other page (e.g. `/dashboard`) the notes page isn't mounted, so nothing visible happens.

## Root Cause Analysis

`nav-main.svelte` note `Sidebar.MenuButton` `onclick` calls `notesStore.select(note)` only. Navigation was never wired in. The `notesStore` singleton persists `selected` across client-side navigation, so `select(note)` before `goto` is sufficient — no extra state plumbing needed.

## Fix Strategy

### Option A: Minimal Fix (recommended)

- Files: `src/routes/dashboard/+page.svelte`, `src/routes/dashboard/[id]/notes/+page.svelte`, `src/lib/components/app-sidebar.svelte`, `src/lib/components/nav-main.svelte`
- Thread `userId` from the pages down to `nav-main`, then `goto` the notes route on click (guarded against re-navigating to the same URL).
- Risk: Low. Effort: S

**Recommended:** Option A — no API/DB/schema changes; pure client-side navigation fix.

## Implementation Tasks

| Task | Agent           | Files                                                                                  | Description                                                                                                                            |
| ---- | --------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Frontend Developer | `src/routes/dashboard/+page.svelte`, `src/routes/dashboard/[id]/notes/+page.svelte` | Pass `userId={data.user.id}` into `<AppSidebar {user} userId={data.user.id} />` (both pages already have `data.user.id`).              |
| 2    | Frontend Developer | `src/lib/components/app-sidebar.svelte`                                              | Accept `userId` prop; forward `<NavMain {userId} />`.                                                                                   |
| 3    | Frontend Developer | `src/lib/components/nav-main.svelte`                                                 | Accept `userId` prop. Change note `onclick` to: `await notesStore.select(note); if (page.url.pathname !== \`/dashboard/${userId}/notes\`) goto(\`/dashboard/${userId}/notes\`)`. Use `goto` from `$app/navigation` and `page` from `$app/stores` (or `$app/state`). |

## Acceptance Criteria

- [ ] Clicking a note in the sidebar from `/dashboard` (or any sidebar page) navigates to `/dashboard/{userId}/notes` and the right panel appears with the clicked note selected.
- [ ] Clicking a note while already on the notes page selects it without a "navigate to same URL" warning.
- [ ] `notesStore.selected` reflects the clicked note after navigation.
- [ ] `bun run check` passes.

## Regression Risk

None expected — `notesStore` is a module singleton; `select` + `goto` is additive. Sidebar still renders identically on both pages.
