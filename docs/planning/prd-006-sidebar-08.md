# PRD-006: Adopt shadcn-svelte `sidebar-08` for the dashboard

**Version:** v0.1.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-28

---

## Overview

Switch the dashboard's sidebar/layout to the shadcn-svelte `sidebar-08` block ("an inset sidebar with secondary navigation"). The project currently clones `sidebar-07`; this replaces the shell with the `sidebar-08` look and DRYs the duplicated `Sidebar.Provider`/`AppSidebar`/`Sidebar.Inset` shell into a `dashboard/+layout.svelte`.

## Problem Statement

The dashboard pages (`dashboard/+page.svelte`, `dashboard/[id]/notes/+page.svelte`) each inline-duplicate the sidebar shell, and the shared `AppSidebar` is broken (imports two non-existent nav components). The user wants the `sidebar-08` visual structure instead of the current `sidebar-07`-derived one.

## Goals

- Render the dashboard with the `sidebar-08` block structure.
- Remove the duplicated sidebar shell from the two dashboard pages (single source of truth in `dashboard/+layout.svelte`).
- Fix the two pre-existing bugs in the same files (see below).

## Non-Goals

- Rewiring nav items to real app routes (keep the block's demo `#` links unless trivial).
- Preserving the `sidebar-07` demo route (decision flagged below).
- Adding new components/abstractions beyond what the block scaffolds.

---

## Feature Specification

### What `add sidebar-08` scaffolds (vega style, verified)

Running `bun x shadcn-svelte@latest add sidebar-08` writes:

| File | Action | Note |
| ---- | ------ | ---- |
| `src/routes/sidebar-08/+page.svelte` | CREATE | Demo page (new route) |
| `src/lib/components/app-sidebar.svelte` | OVERWRITE | Self-contained; hardcoded `data`, **no `user`/`userId` props** |
| `src/lib/components/nav-main.svelte` | OVERWRITE | Demo nav, `#` urls |
| `src/lib/components/nav-projects.svelte` | CREATE | **Fixes bug #1** |
| `src/lib/components/nav-secondary.svelte` | CREATE | **Fixes bug #1** |
| `src/lib/components/nav-user.svelte` | OVERWRITE | Demo user dropdown |

Registry deps (`breadcrumb`, `separator`, `sidebar`, `collapsible`, `dropdown-menu`, `avatar`) are already installed — no new deps.

### Acceptance Criteria

- [ ] `bun x shadcn-svelte@latest add sidebar-08` runs clean (no missing-component compile error).
- [ ] Dashboard renders with the `sidebar-08` inset sidebar + secondary nav.
- [ ] `dashboard/+layout.svelte` owns `Sidebar.Provider` + `AppSidebar` + `Sidebar.Inset`; both dashboard pages only render their header + content.
- [ ] `data.user` is available on dashboard pages (bug #2 fixed) — unauthenticated visit redirects to `/login`.
- [ ] `bun run check` (svelte-check) passes with no errors in the changed files.

---

## Two pre-existing bugs (must be resolved)

**Bug #1 — broken nav imports.** `app-sidebar.svelte` imports `./nav-projects.svelte` and `./nav-secondary.svelte`, which do not exist → compile failure. **Auto-fixed** by the `add` command (it creates both files). No separate action needed; verify after scaffold.

**Bug #2 — `data.user` is undefined at runtime.** Dashboard pages read `data.user.email` / `data.user.id`, but nothing returns `user`. `hooks.server.ts` sets `event.locals.user` (`SessionUser = { id: number; email: string }`). Fix: add `src/routes/dashboard/+layout.server.ts` that reads `locals.user` and either returns it or `redirect(307, '/login')`.

---

## Implementation Plan

### Phase 1: Scaffold the block

**Depends on:** Nothing
**Parallelizable:** Yes (with Phase 2 — independent)

| Task | Agent | Files | Description |
| ---- | ----- | ----- | ----------- |
| 1.1 | Frontend Developer | (CLI) | Run `bun x shadcn-svelte@latest add sidebar-08` from repo root. Confirm `nav-projects.svelte` + `nav-secondary.svelte` now exist (bug #1 fixed). |

### Phase 2: Bridge `locals.user` → `data.user`

**Depends on:** Nothing
**Parallelizable:** Yes (with Phase 1)

| Task | Agent | Files | Description |
| ---- | ----- | ----- | ----------- |
| 2.1 | Frontend Developer | `src/routes/dashboard/+layout.server.ts` (CREATE) | `load` reads `event.locals.user`; if falsy `throw redirect(307, '/login')`; else `return { user }`. |

### Phase 3: DRY the shell + adapt pages

**Depends on:** Phase 1, Phase 2

| Task | Agent | Files | Description |
| ---- | ----- | ----- | ----------- |
| 3.1 | Frontend Developer | `src/routes/dashboard/+layout.svelte` (CREATE) | Wrap `{@render children()}` in `<Sidebar.Provider><AppSidebar /><Sidebar.Inset>{children}</Sidebar.Inset></Sidebar.Provider>`. Import `AppSidebar` + `Sidebar`. |
| 3.2 | Frontend Developer | `src/routes/dashboard/+page.svelte` (MODIFY) | Delete the `Sidebar.Provider`/`AppSidebar`/`Sidebar.Inset` wrapper; keep only `<header>` + content. Drop `AppSidebar`/`Sidebar` imports and the `user`/`userId` props. Keep `data.user.email` welcome text (now valid via Phase 2). |
| 3.3 | Frontend Developer | `src/routes/dashboard/[id]/notes/+page.svelte` (MODIFY) | Same as 3.2 — remove duplicated shell, keep header + notes content. |

**Sub-Agent Guidance:**

- Task 3.1 is the single source of truth for the shell; 3.2/3.3 must NOT re-import `Sidebar.Provider`/`AppSidebar`.
- The block's `AppSidebar` ignores props (hardcoded `data`). Do **not** pass `user`/`userId` to it from the layout (see Decision 3).

### Phase 4: Review

**Depends on:** All implementation phases

| Task | Agent | Description |
| ---- | ----- | ----------- |
| 4.1 | Reviewer | `bun run check` passes; dashboard renders; unauth redirect works; confirm bug #1/#2 resolved. |
| 4.2 | Documentation | Update `docs/planning/changelog.md`. |

---

## Decisions to flag (need user input)

1. **Keep or delete `src/routes/sidebar-07/`?** It's a stale demo clone. Recommend **delete** to avoid confusion (dashboard no longer derives from it).
2. **Keep or delete `src/routes/sidebar-08/`?** Auto-created demo route. Recommend **delete** after adopting the look (it's just the stock demo), unless you want it as a reference.
3. **`sidebar-08`'s `AppSidebar` is self-contained** (hardcoded `data.user = shadcn`, `#` nav). This **regresses PRD/fix-002 note-navigation** (which threaded `userId` → `NavMain` for `/dashboard/{userId}/notes`). Options:
   - **(a)** Accept demo nav (loses in-sidebar note navigation) — minimal, recommended for this layout-only task.
   - **(b)** Re-thread `userId` into the new `AppSidebar` + `NavMain` — more work, out of scope of "change the layout."
4. **Show real user in footer?** Block hardcodes `shadcn`. Minimal option: edit `AppSidebar` to accept an optional `user` prop and pass it to `NavUser` (one small edit). Otherwise footer shows the demo user.

---

## Risks & Mitigations

| Risk | Impact | Likelihood | Mitigation |
| ---- | ------ | ---------- | ---------- |
| `add` overwrites `nav-main.svelte`/`nav-user.svelte` with demo versions | Med | High | Expected; demo nav is fine for layout task. Re-apply note-nav (Decision 3b) only if user wants it. |
| Note-navigation (fix-002) regresses | Med | High | Flagged as Decision 3; not in scope unless user opts in. |
| `data.user` still undefined if `+layout.server.ts` mis-scoped | High | Low | Place load at `dashboard/+layout.server.ts` (covers both dashboard pages). |

## Rollback Strategy

- `git checkout` the overwritten `app-sidebar.svelte`, `nav-main.svelte`, `nav-user.svelte`; delete `nav-projects.svelte`, `nav-secondary.svelte`, `sidebar-08/`, `dashboard/+layout.svelte`, `dashboard/+layout.server.ts`; restore original dashboard pages. No DB/schema change.

---

## Version History

| Version | Date | Summary |
| ------- | ---- | ------- |
| v0.1.0 | 2026-07-28 | Initial plan |
