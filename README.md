# OhMyNotes — SvelteKit auth scaffold (login/register + protected dashboard).

## Prerequisites
- Bun (>=1.2)
- MariaDB (>=10.6) reachable; configure `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) in `.env`.

## Setup
1. `bun install`
2. Copy `.env.example` → `.env` and set `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) for your MariaDB; `SESSION_SECRET` is already generated.
3. Create the database in MariaDB: `CREATE DATABASE ohmynotes;` (or ensure `DB_NAME` exists).
4. `bun run db:migrate` (applies `db/migrations/*.sql` → creates `users`, `notes`, `note_items` and `sessions` tables).
5. `bun run db:seed` (inserts demo users: `demo@ohmynotes.dev` / `admin@ohmynotes.dev`, password `password123`).

## Develop
- `bun run dev` (then open the printed localhost URL)
- Build: `bun run build`
- Type-check: `bun run check`

## Routes
- `/register` — create account → redirects to `/dashboard`
- `/login` — → `/dashboard`
- `/dashboard` — protected by `dashboard/+layout.server.ts` (redirects to `/login` if not authenticated); uses the shadcn-svelte `sidebar-08` block (inset variant, floating panel with rounded corners).
- `/dashboard/[idUser]/[idNote]` — protected; chat-style notes UI for one note. `idUser` is the user's id, `idNote` is the note's id.
- `/dashboard/profile` — protected; edit `username`/`name` and view/revoke active sessions. Linked from the sidebar user menu ("Profile").

## Notes
- `/dashboard/[idUser]/[idNote]` is a chat-style notes UI: a left sidebar lists the user's notes (newest first), and the right panel renders the selected note's items as WhatsApp-style chat bubbles, added via the chat input at the bottom. New notes are created from the chat input.

### API
All endpoints below are ownership-scoped to the authenticated user (session cookie).

| Method | Path | Request body | Response |
|--------|------|--------------|----------|
| `POST` | `/api/auth/register` | `{ email, password }` | `{ user }` |
| `POST` | `/api/auth/login` | `{ email, password }` | `{ user }` |
| `POST` | `/api/auth/logout` | — | `{ success: true }` |
| `PATCH` | `/api/auth/me` | `{ username?, name? }` | `{ user }` |
| `DELETE` | `/api/auth/sessions/[sessionId]` | — | `{ success: true }` |
| `GET` | `/api/notes` | — | `{ notes: [...] }` |
| `POST` | `/api/notes` | `{ title?, content? }` | `{ note }` |
| `GET` | `/api/notes/[noteId]` | — | `{ note }` |
| `PATCH` | `/api/notes/[noteId]` | `{ title?, content? }` | `{ note }` |
| `DELETE` | `/api/notes/[noteId]` | — | `{ success: true }` |
| `GET` | `/api/notes/[noteId]/items` | — | `{ items: NoteItem[] }` |
| `POST` | `/api/notes/[noteId]/items` | `{ content: string }` | `{ item: NoteItem }` |

`NoteItem` shape: `{ id, noteId, content, createdAt }`. `GET .../items` returns the note's items ordered oldest-first; `POST .../items` returns `400` if `content` is empty.

## Auth
- Passwords are hashed with **argon2id** (`@node-rs/argon2`, `src/lib/server/auth.ts`). Accounts seeded before the argon2 migration may still carry a bcrypt hash (`bcryptjs`) — `verifyPassword` detects the hash format and falls back to bcrypt for those, then transparently rehashes to argon2 on the next successful login.
- Two cookies: `session` (JWT access token, 15 min) and `refresh_token` (opaque random token, 30 days). Both `httpOnly`, `sameSite=lax`, `secure` in production.
- Refresh tokens are stored **hashed** (SHA-256) in the `sessions` table (`src/lib/server/sessions.ts`), along with the request's `User-Agent` — the raw token only ever lives in the cookie.
- `src/hooks.server.ts` verifies the access token on every request; if it's missing/expired, it looks up the refresh token in the DB and — if valid — issues a new access token and **rotates** the refresh token (old DB row deleted, new one inserted), so a stolen/reused refresh token only works once.
- `POST /api/auth/logout` deletes the matching `sessions` row and clears both cookies. The dropdown "Log out" item in `nav-user.svelte` calls it and redirects to `/login`.
- `/dashboard/profile` lists all of a user's sessions (best-effort browser/OS label parsed from the `User-Agent`, "This device" badge on the current one) with a per-row revoke button (`DELETE /api/auth/sessions/[sessionId]`, ownership-checked).
- Known limitation: no reuse-detection/grace-period on rotation — two concurrent requests racing to refresh the same expired access token can cause one to fail. Fine for this scaffold; revisit if concurrency becomes an issue.

## Misc
- `vite.config.ts` injects `.env` into `process.env` for dev (SvelteKit doesn't auto-load it).
- DB schema in `src/lib/server/db/schema.ts` (`users`, `notes`, `note_items`, `sessions`); migrations in `db/migrations/`, seeds in `db/seeds/`. No DB-level foreign keys — ownership is enforced in application code (see the `locals.user.id` checks in each API route), not via `REFERENCES`/`ON DELETE CASCADE`.
- `users.username` is auto-generated from the email's local part at registration (deduped on collision, see `generateUniqueUsername` in `src/lib/server/users.ts`); editable later from `/dashboard/profile`.
