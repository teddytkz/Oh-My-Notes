# PRD-009: Roles, Admin User Management, and Removal of Self-Registration

**Version:** v1.0.0
**Status:** Draft
**Author:** Planner Agent
**Created:** 2026-07-30
**Updated:** 2026-07-30

---

## Overview

Introduces a `role` (`administrator` | `user`) on `users`, threads it through the JWT/session so every request can authorize without a DB round-trip, removes public self-registration, and adds an admin-only "User" management area (list/create/delete users, view another user's profile + sessions). Administrators additionally get a sidebar selector to view/manage any single user's notes (full CRUD, not read-only) or "All" users' notes tagged by owner. Regular users see zero behavior change.

## Problem Statement

Today any visitor can self-register (`/register`), every account is equal, and there is no way for an operator to onboard, audit, or remove users, or to look at another user's notes for support/debugging. The app needs an administrator role and a closed-registration model where only admins create accounts.

## Goals

- Only administrators can create new user accounts.
- `role` is available on every authenticated request via the access-token JWT (no extra DB query in `hooks.server.ts`).
- Administrators can list/create/delete users, and view (read-only) another user's profile + active sessions.
- Administrators can switch which user's notes the sidebar/chat view operates on (self, one other user, or "All" combined + owner-tagged), with full create/rename/delete/chat capability on the selected user's notes — identical to that user's own capability.
- Regular (`user`-role) accounts: identical behavior to today, zero new UI surface, zero new required request params.

## Non-Goals

- No editing another user's role/username/name/password from the admin UI (view-only profile in this iteration).
- No revoke-session-for-other-user action.
- No protection against deleting the last remaining administrator (only self-delete is blocked, per explicit product decision).
- No email verification / password-reset / invite-link flow for admin-created users (admin sets the password directly).
- No UI for changing your own role.

---

## Feature Specification

### User Stories

- As a visitor, I can no longer reach `/register` or self-create an account — the app tells administrators to create accounts for me instead (out of scope here beyond removing the flow; no replacement messaging required).
- As an administrator, I see an "Administrator" sidebar group with a "User" link to manage accounts.
- As an administrator, I can create a user by setting email/username/name/password/role directly.
- As an administrator, I can delete a user (except myself), which cascades to their notes, note items, and sessions.
- As an administrator, I can open any user's profile to see their active sessions (read-only).
- As an administrator, I can pick a specific user (or "All") from a selector under the sidebar logo; the Notes list and chat view then operate on that user's notes with full capability; in "All" mode each note is tagged with its owner and creation is disabled (ambiguous owner).
- As a regular user, nothing changes: no selector appears, notes API calls behave exactly as before.

### Acceptance Criteria

- [ ] `users.role` column exists, defaults to `'user'`, and the seeded `admin@admin` row is `'administrator'` (both via migration for existing DBs and via seed SQL for fresh installs).
- [ ] JWT access token payload includes `role`; `App.Locals.user` and `SessionUser` include `role`; no extra DB query added to `hooks.server.ts`'s hot path.
- [ ] `/register`, `register-form.svelte`, `POST /api/auth/register`, and the "Sign up" link in `login-form.svelte` are deleted; no remaining reference to `/register` or `/api/auth/register` anywhere in `src/`.
- [ ] Non-admin users see no "Administrator" sidebar group and no user selector; `nav-main.svelte` placeholder scaffold (Playground/Models/Documentation/Settings) is gone.
- [ ] `GET /api/notes` defaults to the caller's own notes (no params) — byte-identical behavior to today for non-admins.
- [ ] `GET /api/notes?userId=<otherUserId>` returns 403 for a non-admin caller; returns that user's notes for an admin caller.
- [ ] `GET /api/notes?all=1` returns 403 for a non-admin caller; returns every user's notes (each row carrying `ownerUsername`/`ownerName`) for an admin.
- [ ] `POST /api/notes` with body `userId` for someone other than self returns 403 for non-admins; creates the note under that user for admins.
- [ ] `GET/PATCH/DELETE /api/notes/[noteId]` and `GET/POST /api/notes/[noteId]/items` return 404 (not 403, to avoid existence leakage) for a non-owner non-admin; succeed for the owner or any admin.
- [ ] Admin sidebar selector defaults to the admin's own account on login/dashboard load.
- [ ] Switching the selector updates the Notes sidebar list and disables "New note" while "All" is selected.
- [ ] `POST /api/admin/users` — admin-only (403 non-admin, 401 unauthenticated), validates email/password/role, rejects duplicate email/username, returns the created user (no password hash).
- [ ] `DELETE /api/admin/users/[userId]` — admin-only; returns 400 if `userId === locals.user.id`; otherwise deletes the target user's note items, notes, sessions, then the user row, in a transaction; 404 if target doesn't exist.
- [ ] `/dashboard/admin/users` — admin-only (403/redirect for non-admin), lists all users with "Profile" link, "Delete" button (disabled/hidden for the current admin's own row), and "Add user" dialog.
- [ ] `/dashboard/admin/users/[userId]` — admin-only, shows target user's username/name/email/role and their sessions list, no revoke button, no edit form.
- [ ] `bun run check` (svelte-check) passes with no new type errors after `role` is threaded through `SessionUser`/`App.Locals`.

---

## Technical Design

### Architecture Overview

Role travels in the 15-minute JWT access token (`session` cookie), exactly like `id`/`email` do today. `hooks.server.ts` needs **no changes** — it already assigns whatever `verifyAccessToken`/`rotateSession` return to `locals.user`; once those two functions carry `role`, it flows through automatically. `rotateSession` (refresh-token path, `sessions.ts`) re-reads `role` from the `users` table on every silent refresh, so a role change made by an admin self-heals within at most one access-token lifetime (15 min) even without the user logging out — this bounds the JWT-staleness window (see Risks).

Notes authorization moves from "hard-scoped to `locals.user.id`" to "owner OR `locals.user.role === 'administrator'`", checked per-request server-side — the client's selected "viewing as" user is never trusted, only used to pick which query params to send; the server independently re-derives what's allowed.

### Codebase Context

- No DB-level FKs (migration `0007`); cascading delete must be done in application code inside a `db.transaction`.
- Existing per-route pattern: every API route does its own `if (!locals.user) throw error(401, ...)` check inline (no shared auth-guard helper) — new admin routes follow the same inline-check convention rather than introducing a new helper.
- `+page.server.ts` loads call server modules (`getUserProfile`, `listSessionsWithCurrent`) directly, not via `fetch` to the app's own API — the admin "User" list/profile pages follow the same pattern; only real *mutations* (create/delete user) get API routes, matching how `/dashboard/profile` only has API routes for `PATCH`/session-revoke, not for its own `GET`.
- `drizzle-orm/mysql-core` ships `mysqlEnum`, already available in the installed `drizzle-orm` version — used for the new `role` column instead of a free-text `varchar` + app-level validation.
- No `select` UI component installed (`src/lib/components/ui/` has no `select/`); the admin "viewing as" picker is a native `<select>` — a native form control is sufficient here (single-level list of user names), no need to pull in a new shadcn component for it.

### Data Model

`db/migrations/0008_user_roles.sql` (new file, following the plain-SQL, no-multi-file-transaction style of `0005`/`0007`):

```sql
ALTER TABLE `users`
  ADD COLUMN `role` ENUM('administrator', 'user') NOT NULL DEFAULT 'user';

UPDATE `users` SET `role` = 'administrator' WHERE `email` = 'admin@admin';
```

`src/lib/server/db/schema.ts` — add to the `users` table definition and export a `Role` type for reuse elsewhere (avoids a duplicate literal union in `auth.ts`):

```ts
import { mysqlTable, int, varchar, text, timestamp, mysqlEnum } from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
  id: int('id').autoincrement().primaryKey(),
  username: varchar('username', { length: 32 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull().default(''),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: mysqlEnum('role', ['administrator', 'user']).notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull()
});

export type User = typeof users.$inferSelect;
export type Role = User['role'];
```

`db/seeds/001_users.sql` — set role directly on insert (covers fresh installs; the migration's `UPDATE` covers already-migrated existing DBs):

```sql
INSERT IGNORE INTO `users` (`username`, `name`, `email`, `password_hash`, `role`) VALUES
  ('admin', 'Admin', 'admin@admin', 'fdd', 'administrator');
```

### API Changes

**Auth / session plumbing**

| File | Change |
|---|---|
| `src/lib/server/auth.ts` | `SessionUser = { id: number; email: string; role: Role }` (`import type { Role } from './db/schema'`). `signAccessToken` signs `{ id, email, role }`. `verifyAccessToken` validates `payload.role === 'administrator' \| 'user'` before returning. |
| `src/app.d.ts` | `Locals.user?: { id: number; email: string; role: 'administrator' \| 'user' }`. |
| `src/hooks.server.ts` | No code change expected — verify `role` flows through since it just assigns the `SessionUser` object returned by `verifyAccessToken`/`rotateSession`. |
| `src/lib/server/sessions.ts` | `rotateSession`'s user lookup (currently `select({ id: users.id, email: users.email })`) adds `role: users.role`. |
| `src/routes/api/auth/login/+server.ts` | `signAccessToken({ id: user.id, email: user.email, role: user.role })` — `user` already comes from `db.select().from(users)` (full row), so `role` is already present, just pass it through. |

**Notes endpoints — admin-scoped querying**

`src/routes/api/notes/+server.ts`:
- `GET` gains two optional query params:
  - `?all=1` — admin-only (403 for non-admin); returns notes for every user. Response rows gain `ownerUsername: string | null` and `ownerName: string | null` via a `LEFT JOIN users ON users.id = notes.userId` (always joined, even in single-user mode, so there is one response shape, not two).
  - `?userId=<id>` — if `<id> !== locals.user.id`, requires `locals.user.role === 'administrator'` (else 403); otherwise scopes to that user.
  - Neither param → defaults to `locals.user.id` (today's exact behavior, unchanged for non-admins).
  - If both `all=1` and `userId` given, `all` wins.
- `POST` gains optional body field `userId?: number` — same authorization rule as the `GET` `userId` param (self always allowed; other users only if `locals.user.role === 'administrator'`, else 403); the note is inserted with that `userId` instead of always `locals.user.id`.

`src/routes/api/notes/[noteId]/+server.ts` and `src/routes/api/notes/[noteId]/items/+server.ts`:
- `getOwnedNote()` in both files changes its ownership check from `note.userId !== locals.user.id` to `note.userId !== locals.user.id && locals.user.role !== 'administrator'`. Still throws `404` (not `403`) on failure — matches existing behavior of not leaking whether a note id exists.
- `[noteId]/items/+server.ts`'s `getOwnedNote` currently filters by `and(eq(notes.id, noteId), eq(notes.userId, locals.user.id))` in the `WHERE` clause; change to select by `id` only, then check ownership-or-admin in code (matching the pattern already used in `[noteId]/+server.ts`).

**New admin user-management endpoints**

`src/routes/api/admin/users/+server.ts` (new):
- `POST` — create a user.
  - Auth: 401 if no `locals.user`; 403 if `locals.user.role !== 'administrator'`.
  - Request body: `{ email: string; password: string; username?: string; name?: string; role?: 'administrator' | 'user' }`.
  - Validation (mirrors the deleted register endpoint + `/api/auth/me`'s username checks): email regex, `password.length >= 8`, `role` whitelisted to exactly `'administrator'`/`'user'` (default `'user'`) — 400 on any violation; 409 if email already registered; if `username` omitted, derive via existing `generateUniqueUsername(email)`, else validate with existing `validateUsername` + uniqueness check (409 on collision).
  - `passwordHash = await hashPassword(password)` (reuse `auth.ts`).
  - Insert user, respond `{ user: { id, username, name, email, role, createdAt } }` — no password hash in response, no session/cookies created (admin is not logging in as the new user).

`src/routes/api/admin/users/[userId]/+server.ts` (new):
- `DELETE` — delete a user.
  - Auth: 401/403 as above.
  - 400 if `Number(params.userId) === locals.user.id` ("Cannot delete your own account").
  - 404 if target user row doesn't exist.
  - Else, in `db.transaction(async (tx) => { ... })`: collect the target's note ids, delete `note_items` where `noteId IN (...)`, delete `notes` where `userId = target`, delete `sessions` where `userId = target`, delete the `users` row itself — in that order.
  - Respond `{ success: true }`.

No `GET /api/admin/users` or `GET /api/admin/users/[userId]` endpoints are added — the two admin pages below get this data straight from `+page.server.ts` loads calling server functions directly, matching the codebase's existing `getUserProfile`-from-`+page.server.ts` convention; a GET API for data only the SSR page needs would be unused duplication.

### UI Changes

**Deleted (self-registration removal)**
- `src/routes/register/` (whole directory, i.e. `+page.svelte`)
- `src/lib/components/register-form.svelte`
- `src/routes/api/auth/register/` (whole directory)
- In `src/lib/components/login-form.svelte`: remove the `FieldDescription` block ("Don't have an account? Sign up" / `<a href="/register">`).

**New admin routes**
- `src/routes/dashboard/admin/+layout.server.ts` (new) — single admin guard for everything under `/dashboard/admin/*`: `if (!locals.user) throw redirect(307, '/login'); if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');`. No `+layout.svelte` needed (SvelteKit renders children through the parent layout when a segment has no `+layout.svelte` of its own) — Frontend Developer should double-check this at implementation time; if SvelteKit in this version requires an explicit passthrough, add a one-line `<slot />`-equivalent `+layout.svelte`.
- `src/routes/dashboard/admin/users/+page.server.ts` (new) — re-checks the admin guard (matches the existing redundant-guard convention seen in `dashboard/profile/+page.server.ts` re-checking `locals.user` despite the parent `dashboard/+layout.server.ts` already guarding it), then `return { users: await listAllUsers() }`.
- `src/routes/dashboard/admin/users/+page.svelte` (new) — table/list of `data.users` with per-row "Profile" link (`/dashboard/admin/users/[id]`) and "Delete" button (hidden/disabled when `u.id === $page.data.user.id`, i.e. the logged-in admin's own row), calling `DELETE /api/admin/users/[id]` then `invalidateAll()`. "Add user" button opens a `Dialog` (reuse the `Dialog`/`Field`/`Input` primitives already used in `nav-notes.svelte` and `dashboard/profile/+page.svelte`) with email/username(optional)/name/password/role fields, `POST`s to `/api/admin/users`, then `invalidateAll()`.
- `src/routes/dashboard/admin/users/[userId]/+page.server.ts` (new) — admin guard, `getUserProfile(Number(params.userId))` (existing, already generic — reused as-is), 404 if not found, `listSessionsWithCurrent(targetId, null)` (existing — the `current` flag will just always be `false` when viewed by an admin, which is correct and needs no special-casing). Returns `{ profile, sessions }`.
- `src/routes/dashboard/admin/users/[userId]/+page.svelte` (new) — read-only profile fields (username/name/email/role) + sessions list, visually modeled on `dashboard/profile/+page.svelte`'s sessions `<section>` but with the "Revoke" button and the profile-edit form/password dialog removed entirely (view-only).

**Sidebar / notes UI**

- `src/routes/dashboard/+layout.server.ts` — `user` payload gains `role: profile.role`; load also returns `adminUsers: profile.role === 'administrator' ? await listAllUsers() : []` (new `listAllUsers()` export added to `src/lib/server/users.ts`, Data Engineer-owned file).
- `src/routes/dashboard/+layout.svelte` — passes `adminUsers={data.adminUsers}` through to `<AppSidebar>`.
- `src/lib/components/app-sidebar.svelte`:
  - `user` prop type gains `role`; new optional `adminUsers?: { id: number; username: string; name: string; email: string; role: Role }[]` prop.
  - Remove the unused `data.navMain` array (module script, current lines ~18-104) and the `data.navSecondary`/`data.projects` arrays stay untouched (out of scope — not part of this request).
  - `<NavMain items={data.navMain} />` → `{#if user?.role === 'administrator'}<NavMain />{/if}` (no props — see below).
  - Add, inside `Sidebar.Header`, below the existing logo `Sidebar.MenuItem`, an admin-only native `<select>` bound to `notesStore.viewUserId` (defaulting to `user.id` when `null`), listing `adminUsers` by `name || username` (marking the admin's own row) plus a trailing `"All"` option; `onchange` calls `notesStore.setViewUser(...)`.
- `src/lib/components/nav-main.svelte` — full rewrite: drop all placeholder data/props/collapsible logic; becomes a self-contained `Sidebar.Group` titled **"Administrator"** with one `Sidebar.MenuItem` linking to `/dashboard/admin/users`, labeled "User" (e.g. `@lucide/svelte/icons/users`).
- `src/lib/components/nav-notes.svelte`:
  - Note links: `/dashboard/${note.userId}/${note.id}` (uses the note's own owner id, not the `userId` prop) — this is what makes links correct in "viewing another user" and "All" modes.
  - `openCreate`'s `Sidebar.GroupAction` ("+") hidden/disabled when `notesStore.viewUserId === 'all'` (create has no unambiguous owner in All mode — flagged in Risks as a UX call made here, not explicit in the request).
  - `submit()`'s post-create `goto` uses `notesStore.selected.userId` instead of the `userId` prop.
  - Owner tag: when `notesStore.viewUserId === 'all'`, render `note.ownerUsername` (small muted badge) next to the title.
- `src/lib/notes.svelte.ts`:
  - `Note` type gains `ownerUsername?: string | null; ownerName?: string | null`.
  - New state: `viewUserId = $state<number | "all" | null>(null)` (`null` = self, the default).
  - `load()` builds the fetch URL from `viewUserId`: `"all"` → `/api/notes?all=1`; a number → `/api/notes?userId=<n>`; `null` → `/api/notes` (byte-identical to current behavior for regular users, who never set `viewUserId`).
  - `create()` includes `userId: this.viewUserId` in the POST body only when `viewUserId` is a number (not `"all"`, not `null`).
  - New method `setViewUser(v: number | "all")`: sets `viewUserId`, clears `selected`/`items`/`notes`, calls `load()`.
- `src/routes/dashboard/[idUser]/[idNote]/+page.svelte` — **no functional change expected.** `idUser` in the URL was already unused for auth (only for link construction, now handled by `note.userId` in `nav-notes.svelte`); note selection already goes through `notesStore.notes` (now correctly scoped) and per-note API calls (now owner-or-admin authorized). Frontend Developer should still smoke-test this route in all three admin scopes (self / other user / all) as part of implementation, but no code path here needs editing on current understanding.

---

## Implementation Plan

### Phase 1: Data layer

**Depends on:** Nothing
**Parallelizable:** N/A (single agent, sequential file set)

| Task | Agent | Files | Description |
|---|---|---|---|
| 1.1 | Data Engineer | `db/migrations/0008_user_roles.sql` (new) | `ALTER TABLE users ADD COLUMN role ENUM('administrator','user') NOT NULL DEFAULT 'user';` + `UPDATE users SET role='administrator' WHERE email='admin@admin';` |
| 1.2 | Data Engineer | `src/lib/server/db/schema.ts` | Add `role: mysqlEnum('role', ['administrator','user']).notNull().default('user')` to `users`; export `Role = User['role']`. |
| 1.3 | Data Engineer | `db/seeds/001_users.sql` | Add `role` column + `'administrator'` value to the `INSERT IGNORE`. |
| 1.4 | Data Engineer | `src/lib/server/sessions.ts` | `rotateSession`'s user select gains `role: users.role`. |
| 1.5 | Data Engineer | `src/lib/server/users.ts` | Add `listAllUsers(): Promise<Pick<User,'id'|'username'|'name'|'email'|'role'|'createdAt'>[]>` (select all, `orderBy(asc(users.username))`; add `asc` to the `drizzle-orm` import). |

### Phase 2: Backend — auth plumbing, notes authorization, admin endpoints

**Depends on:** Phase 1 (needs `Role` type + `role` column)
**Parallelizable:** Yes, internally — 2.1/2.2 (auth core) block 2.3-2.7, but 2.3-2.7 can be split across sub-agents once 2.1/2.2 land since they touch disjoint files.

| Task | Agent | Files | Description |
|---|---|---|---|
| 2.1 | Backend Developer | `src/lib/server/auth.ts` | `SessionUser` gains `role: Role` (type-only import from `./db/schema`); `signAccessToken`/`verifyAccessToken` sign/validate `role`. |
| 2.2 | Backend Developer | `src/app.d.ts` | `Locals.user` gains `role: 'administrator' \| 'user'`. |
| 2.3 | Backend Developer | `src/routes/api/auth/login/+server.ts` | Pass `role: user.role` into `signAccessToken`. |
| 2.4 | Backend Developer | `src/routes/api/auth/register/+server.ts` (delete), `src/routes/api/auth/register/` (delete dir) | Remove self-registration endpoint. |
| 2.5 | Backend Developer | `src/routes/api/notes/+server.ts` | `GET`: `?all=1` (admin-only) and `?userId=` (self or admin) params, default self; add `ownerUsername`/`ownerName` via `LEFT JOIN users`. `POST`: optional body `userId` (self or admin only, else 403). |
| 2.6 | Backend Developer | `src/routes/api/notes/[noteId]/+server.ts`, `src/routes/api/notes/[noteId]/items/+server.ts` | Relax `getOwnedNote` ownership check to `owner OR role === 'administrator'`; keep 404 on failure. |
| 2.7 | Backend Developer | `src/routes/api/admin/users/+server.ts` (new), `src/routes/api/admin/users/[userId]/+server.ts` (new) | `POST` create user (validation per spec above, reuse `hashPassword`/`generateUniqueUsername`/`validateUsername`); `DELETE` cascade-delete user in a `db.transaction` with the self-delete guard. |
| 2.8 | Backend Developer | `src/hooks.server.ts` | Verify only — confirm `role` flows through with no edits needed; if SvelteKit/TS complains, adjust minimally. |

**Sub-Agent Guidance:** 2.5, 2.6, and 2.7 touch entirely disjoint files and can run as parallel sub-agents once 2.1/2.2 are done.

### Phase 3: Frontend — registration removal, admin pages, sidebar/store

**Depends on:** Phase 1 (`listAllUsers`) and Phase 2 (`Role`/`Locals.user` types, notes API contract: `ownerUsername`/`ownerName`, `?userId=`/`?all=1`/body `userId`)
**Parallelizable:** Yes — 3.1/3.2 (registration removal) have no dependency on Phase 1/2 and can start immediately in parallel with Phase 2; the rest depends on the notes API contract from 2.5/2.6.

| Task | Agent | Files | Description |
|---|---|---|---|
| 3.1 | Frontend Developer | `src/routes/register/` (delete), `src/lib/components/register-form.svelte` (delete) | Remove registration page + form. |
| 3.2 | Frontend Developer | `src/lib/components/login-form.svelte` | Remove the "Sign up" / `/register` `FieldDescription` block. |
| 3.3 | Frontend Developer | `src/routes/dashboard/+layout.server.ts`, `src/routes/dashboard/+layout.svelte` | Thread `role` into `user`; add `adminUsers` (via `listAllUsers()`, admin-only) to load data; pass `adminUsers` prop to `AppSidebar`. |
| 3.4 | Frontend Developer | `src/lib/components/app-sidebar.svelte`, `src/lib/components/nav-main.svelte` | Role-gate `NavMain` (no props); rewrite `nav-main.svelte` as the "Administrator" group → `/dashboard/admin/users`; add admin-only `<select>` user-scope picker under the header logo, wired to `notesStore.viewUserId`/`setViewUser`; remove unused `data.navMain`. |
| 3.5 | Frontend Developer | `src/lib/notes.svelte.ts` | Add `viewUserId`, `setViewUser`, scope-aware `load()`/`create()`, `Note.ownerUsername`/`ownerName`. |
| 3.6 | Frontend Developer | `src/lib/components/nav-notes.svelte` | Links use `note.userId`; hide/disable "New note" when `viewUserId === 'all'`; render owner tag in All mode; fix post-create `goto`. |
| 3.7 | Frontend Developer | `src/routes/dashboard/admin/+layout.server.ts` (new) | Admin-only guard for `/dashboard/admin/*`. |
| 3.8 | Frontend Developer | `src/routes/dashboard/admin/users/+page.server.ts` (new), `src/routes/dashboard/admin/users/+page.svelte` (new) | List users, "Add user" dialog (`POST /api/admin/users`), "Delete" (hidden for own row, `DELETE /api/admin/users/[id]`), "Profile" link. |
| 3.9 | Frontend Developer | `src/routes/dashboard/admin/users/[userId]/+page.server.ts` (new), `src/routes/dashboard/admin/users/[userId]/+page.svelte` (new) | Read-only target-user profile + sessions list (no revoke, no edit). |

**Sub-Agent Guidance:** 3.1/3.2 parallel with everything else. 3.3 must land before 3.4/3.6 (they consume `adminUsers`/`role`). 3.5 must land before 3.6 (nav-notes consumes the store's new fields/methods). 3.7-3.9 are independent of 3.4-3.6 and can run in parallel with them once 3.3 lands.

### Phase 4: Review & Documentation (Always Last)

**Depends on:** Phases 1-3

| Task | Agent | Description |
|---|---|---|
| 4.1 | Reviewer | Verify all acceptance criteria above; specifically exercise: non-admin `?userId=`/`all=1` → 403; owner-or-admin 404 semantics on `[noteId]` routes; self-delete 400; cascade-delete transaction correctness (notes/items/sessions all gone, other users' data untouched); admin sidebar defaults to self on load; regression-test the existing non-admin notes flow end-to-end (create/rename/delete/chat) for zero behavior change. |
| 4.2 | Security | Threat-model checklist below — JWT role staleness window, admin-impersonation-style full access, self-delete guard, role whitelist on user creation, no leftover `/register` references. |
| 4.3 | Documentation | Update any user-facing/API docs (e.g. `README.md` dashboard-routes note mentioned in recent commit history) to describe roles, admin routes, and the removed registration flow. |

---

## Risks & Mitigations

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| JWT `role` staleness: a demoted/promoted admin keeps old privileges for up to 15 min (access-token TTL) until the next silent refresh (`rotateSession`) re-reads `role` from the DB | Medium | Low | Explicitly accepted tradeoff per product ask (15-min TTL is already the app's existing risk window for `id`/`email` staleness too); refresh-token rotation self-heals it. Flag to Security for sign-off, not a blocker. |
| Admin has full read/write on another user's notes when that user is selected — a compromised/malicious admin session can read/alter/delete any user's data | Medium-High | Low (requires an admin account to already be compromised) | This is the explicit, confirmed product requirement (not an oversight). Server-side authorization is re-derived per request from `locals.user.role`, never trusted from client state — Security should verify no endpoint trusts a client-supplied "is admin" flag. |
| No "last remaining administrator" protection — admins can delete each other down to zero admins, only self-delete is blocked | Low-Medium | Low | Explicit product decision ("block self-delete outright, that's simplest"); noted here for Security sign-off, not implemented. |
| `mysqlEnum` migration on a live table with existing rows | Low | Low | `ADD COLUMN ... DEFAULT 'user'` backfills existing rows automatically in MySQL/MariaDB; the follow-up `UPDATE` only touches the one known admin row. |
| Native `<select>` for the admin scope picker vs. a richer combobox | Low (cosmetic) | N/A | Deliberate simplification — a plain list of usernames doesn't need more; upgrade to a shadcn `Select`/`Combobox` later if the admin user list grows large enough to need search. |

## Rollback Strategy

- Schema: no down-migration file exists anywhere in this repo's convention (`0001`-`0007` are all forward-only); rollback is a manual `ALTER TABLE users DROP COLUMN role;` if ever needed — not automated, matching existing project convention.
- Code: revert the merge commit(s) for Phases 2-3; Phase 1's migration can stay applied (an unused `role` column is harmless) or be manually dropped as above.
- No data migration is destructive — the only `UPDATE` sets one known row's role; cascade-delete only runs on explicit admin action against a specific target user, not as part of this rollout.

---

## File-by-File Summary

**Data Engineer**
- Add: `db/migrations/0008_user_roles.sql`
- Modify: `src/lib/server/db/schema.ts`, `db/seeds/001_users.sql`, `src/lib/server/sessions.ts`, `src/lib/server/users.ts`

**Backend Developer**
- Modify: `src/lib/server/auth.ts`, `src/app.d.ts`, `src/routes/api/auth/login/+server.ts`, `src/routes/api/notes/+server.ts`, `src/routes/api/notes/[noteId]/+server.ts`, `src/routes/api/notes/[noteId]/items/+server.ts`
- Delete: `src/routes/api/auth/register/+server.ts` (and dir)
- Add: `src/routes/api/admin/users/+server.ts`, `src/routes/api/admin/users/[userId]/+server.ts`
- Verify only (no expected edit): `src/hooks.server.ts`

**Frontend Developer**
- Delete: `src/routes/register/+page.svelte` (and dir), `src/lib/components/register-form.svelte`
- Modify: `src/lib/components/login-form.svelte`, `src/routes/dashboard/+layout.server.ts`, `src/routes/dashboard/+layout.svelte`, `src/lib/components/app-sidebar.svelte`, `src/lib/components/nav-notes.svelte`, `src/lib/notes.svelte.ts`
- Rewrite: `src/lib/components/nav-main.svelte`
- Add: `src/routes/dashboard/admin/+layout.server.ts`, `src/routes/dashboard/admin/users/+page.server.ts`, `src/routes/dashboard/admin/users/+page.svelte`, `src/routes/dashboard/admin/users/[userId]/+page.server.ts`, `src/routes/dashboard/admin/users/[userId]/+page.svelte`
- Verify only (no expected edit): `src/routes/dashboard/[idUser]/[idNote]/+page.svelte`

---

## Security Checklist (for Step 3 Security review)

1. JWT role staleness — confirm 15-min bound and that `rotateSession` genuinely re-reads `role` from DB on every refresh (`src/lib/server/sessions.ts`).
2. Self-delete guard present and correct (`params.userId === locals.user.id` comparison uses `Number()` on both sides consistently).
3. Every notes endpoint's admin-bypass re-checks `locals.user.role` server-side per request — none trust a client-sent "isAdmin"/scope flag directly.
4. Non-admin passing `?userId=<other>` or `all=1` on `GET /api/notes`, or `userId` in `POST /api/notes` body for someone else, returns 403 (not a silent fallback to self, not a 500).
5. `POST /api/admin/users` whitelists `role` to exactly `'administrator'`/`'user'` (400 on anything else) before it ever reaches the `mysqlEnum` column.
6. `POST /api/admin/users` enforces the same `password.length >= 8` floor as the deleted register flow and `/api/auth/password`.
7. Grep confirms zero remaining references to `/register` or `/api/auth/register` in `src/` after deletion.
8. `DELETE /api/admin/users/[userId]` transaction: verify no partial-delete state is possible (all four deletes inside one `db.transaction`).

---

## Version History

| Version | Date | Summary |
|---|---|---|
| v1.0.0 | 2026-07-30 | Initial draft |
