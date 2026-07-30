# OhMyNotes — SvelteKit auth scaffold (login/register + protected dashboard).

## Prerequisites
- Bun (>=1.2)
- MariaDB (>=10.6) reachable; configure `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) in `.env`.

## Setup
1. `bun install`
2. Copy `.env.example` → `.env` and set `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` (and `DB_PORT`) for your MariaDB; `SESSION_SECRET` is already generated.
3. Create the database in MariaDB: `CREATE DATABASE ohmynotes;` (or ensure `DB_NAME` exists).
4. `bun run db:migrate` (applies `db/migrations/*.sql` → creates `users` and `notes` tables).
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

## Notes
- `/dashboard/[idUser]/[idNote]` is a chat-style notes UI: a left sidebar lists the user's notes (newest first), and the right panel renders the selected note's items as WhatsApp-style chat bubbles, added via the chat input at the bottom. New notes are created from the chat input.

### API
All endpoints are ownership-scoped to the authenticated user (JWT cookie).

| Method | Path | Request body | Response |
|--------|------|--------------|----------|
| `GET` | `/api/notes` | — | `{ notes: [...] }` |
| `POST` | `/api/notes` | `{ title?, content? }` | `{ note }` |
| `GET` | `/api/notes/[noteId]` | — | `{ note }` |
| `PATCH` | `/api/notes/[noteId]` | `{ title?, content? }` | `{ note }` |
| `DELETE` | `/api/notes/[noteId]` | — | `{ success: true }` |
| `GET` | `/api/notes/[noteId]/items` | — | `{ items: NoteItem[] }` |
| `POST` | `/api/notes/[noteId]/items` | `{ content: string }` | `{ item: NoteItem }` |

`NoteItem` shape: `{ id, noteId, content, createdAt }`. `GET .../items` returns the note's items ordered oldest-first; `POST .../items` returns `400` if `content` is empty.

## Misc
- Session is a stateless JWT; logout = clear the cookie (no `/api/auth/logout` route yet).
- `vite.config.ts` injects `.env` into `process.env` for dev (SvelteKit doesn't auto-load it).
- DB schema in `src/lib/server/db/schema.ts` (`users`, `notes`); migrations in `db/migrations/`, seeds in `db/seeds/`.
