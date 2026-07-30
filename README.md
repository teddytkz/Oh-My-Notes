# OhMyNotes — SvelteKit auth scaffold (login + protected dashboard, admin-managed users).

## Prerequisites
- Bun (>=1.2)
- MariaDB (>=10.6) reachable; configure `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) in `.env`.

## Setup
1. `bun install`
2. Copy `.env.example` → `.env` and set `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) for your MariaDB; `SESSION_SECRET` is already generated.
3. Create the database in MariaDB: `CREATE DATABASE ohmynotes;` (or ensure `DB_NAME` exists).
4. `bun run db:migrate` (applies `db/migrations/*.sql` → creates `users`, `notes`, `note_items` and `sessions` tables).
5. `bun run db:seed` (inserts one seed user: `admin@admin` / username `admin`, role `administrator` — the seeded `password_hash` is a placeholder, not a usable password; set a real password by having another administrator create your account, or update the row directly).

## Develop
- `bun run dev` (then open the printed localhost URL)
- Build: `bun run build`
- Type-check: `bun run check`

## Routes
- `/login` — → `/dashboard`
- `/dashboard` — protected by `dashboard/+layout.server.ts` (redirects to `/login` if not authenticated); uses the shadcn-svelte `sidebar-08` block (inset variant, floating panel with rounded corners).
- `/dashboard/[idUser]/[idNote]` — protected; chat-style notes UI for one note. `idUser` is the user's id, `idNote` is the note's id.
- `/dashboard/profile` — protected; edit `username`/`name` and view/revoke active sessions. Linked from the sidebar user menu ("Profile").
- `/dashboard/admin/users` — admin-only (`dashboard/admin/+layout.server.ts` guards the whole `/dashboard/admin/*` subtree); lists all users, create via an "Add user" dialog, delete (disabled for the admin's own row).
- `/dashboard/admin/users/[userId]` — admin-only; read-only view of another user's profile (`username`/`name`/`email`/`role`) and their active sessions (no revoke button).

## Notes
- `/dashboard/[idUser]/[idNote]` is a chat-style notes UI: a left sidebar lists the user's notes (newest first), and the right panel renders the selected note's items as WhatsApp-style chat bubbles, added via the chat input at the bottom. New notes are created from the chat input.

### API
All endpoints below are ownership-scoped to the authenticated user (session cookie); administrators additionally have owner-or-admin access to any user's notes and exclusive access to the `/api/admin/*` endpoints.

| Method | Path | Request body | Response |
|--------|------|--------------|----------|
| `POST` | `/api/auth/login` | `{ email, password }` | `{ user }` |
| `POST` | `/api/auth/logout` | — | `{ success: true }` |
| `PATCH` | `/api/auth/me` | `{ username?, name? }` | `{ user }` |
| `DELETE` | `/api/auth/sessions/[sessionId]` | — | `{ success: true }` |
| `GET` | `/api/notes` | — | `{ notes: [...] }` (own notes; admins can pass `?userId=<id>` for another user's notes, or `?all=1` for every user's notes with `ownerUsername`/`ownerName` on each row — both `403` for non-admins) |
| `POST` | `/api/notes` | `{ title?, content?, userId? }` | `{ note }` (`userId` creates the note under another user — admin-only, `403` for non-admins) |
| `GET` | `/api/notes/[noteId]` | — | `{ note }` |
| `PATCH` | `/api/notes/[noteId]` | `{ title?, content? }` | `{ note }` |
| `DELETE` | `/api/notes/[noteId]` | — | `{ success: true }` |
| `GET` | `/api/notes/[noteId]/items` | — | `{ items: NoteItem[] }` |
| `POST` | `/api/notes/[noteId]/items` | `{ content: string }` | `{ item: NoteItem }` |
| `POST` | `/api/admin/users` | `{ email, password, username?, name?, role? }` | `{ user }` — admin-only (`403` non-admin), `409` on duplicate email/username |
| `DELETE` | `/api/admin/users/[userId]` | — | `{ success: true }` — admin-only; `400` on self-delete, `404` if the target doesn't exist |

`NoteItem` shape: `{ id, noteId, content, createdAt }`. `GET .../items` returns the note's items ordered oldest-first; `POST .../items` returns `400` if `content` is empty. Note routes scoped to a single `noteId` return `404` (not `403`) for a non-owner non-admin, to avoid leaking whether the note exists.

## Auth
- Passwords are hashed with **argon2id** (`@node-rs/argon2`, `src/lib/server/auth.ts`). Accounts seeded before the argon2 migration may still carry a bcrypt hash (`bcryptjs`) — `verifyPassword` detects the hash format and falls back to bcrypt for those, then transparently rehashes to argon2 on the next successful login.
- Two cookies: `session` (JWT access token, 15 min) and `refresh_token` (opaque random token, 30 days). Both `httpOnly`, `sameSite=lax`, `secure` in production.
- Refresh tokens are stored **hashed** (SHA-256) in the `sessions` table (`src/lib/server/sessions.ts`), along with the request's `User-Agent` — the raw token only ever lives in the cookie.
- `src/hooks.server.ts` verifies the access token on every request; if it's missing/expired, it looks up the refresh token in the DB and — if valid — issues a new access token and **rotates** the refresh token (old DB row deleted, new one inserted), so a stolen/reused refresh token only works once.
- `POST /api/auth/logout` deletes the matching `sessions` row and clears both cookies. The dropdown "Log out" item in `nav-user.svelte` calls it and redirects to `/login`.
- `/dashboard/profile` lists all of a user's sessions (best-effort browser/OS label parsed from the `User-Agent`, "This device" badge on the current one) with a per-row revoke button (`DELETE /api/auth/sessions/[sessionId]`, ownership-checked).
- Known limitation: no reuse-detection/grace-period on rotation — two concurrent requests racing to refresh the same expired access token can cause one to fail. Fine for this scaffold; revisit if concurrency becomes an issue.
- Self-registration has been removed — accounts can only be created by an administrator via `/dashboard/admin/users`. `role` (`'administrator' | 'user'`, `users.role` in `src/lib/server/db/schema.ts`) is signed into the JWT access token alongside `id`/`email` (`src/lib/server/auth.ts`) and re-read from the DB on every refresh-token rotation (`src/lib/server/sessions.ts`), so a role change made by an admin takes effect for the affected user within one access-token lifetime (15 min) at most, without requiring them to log out.

## Roles & Administration
- Two roles: `administrator` and `user` (default). The seeded `admin@admin` account is `administrator`; all other accounts start as `user`.
- Administrators get an "Administrator" sidebar group linking to `/dashboard/admin/users`, where they can create users (email/password/username/name/role) and delete users. Deleting a user cascades to that user's notes, note items, and sessions in one transaction; an admin cannot delete their own account.
- Administrators can open any user's `/dashboard/admin/users/[userId]` page for a read-only view of that user's profile and active sessions (no revoke, no edit).
- A "viewing as" `<select>` under the sidebar logo (admin-only) lets an administrator switch the Notes list/chat view between themselves, one specific other user (full create/rename/delete/chat capability on that user's notes, identical to the user's own), or "All" (every user's notes, each tagged with an owner badge; note creation is disabled in this mode since there's no single target owner).

## Misc
- `vite.config.ts` injects `.env` into `process.env` for dev (SvelteKit doesn't auto-load it).
- DB schema in `src/lib/server/db/schema.ts` (`users`, `notes`, `note_items`, `sessions`); migrations in `db/migrations/`, seeds in `db/seeds/`. No DB-level foreign keys — ownership is enforced in application code (see the `locals.user.id` checks in each API route), not via `REFERENCES`/`ON DELETE CASCADE`.
- `users.username` is auto-generated from the email's local part when an administrator creates a user without specifying one (deduped on collision, see `generateUniqueUsername` in `src/lib/server/users.ts`); editable later from `/dashboard/profile`.
