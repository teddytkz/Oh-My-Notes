import { json, error } from '@sveltejs/kit';
import { asc, eq, sql } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteItems, users } from '$lib/server/db/schema';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const all = url.searchParams.get('all') === '1';
	const userIdParam = url.searchParams.get('userId');

	let userIdFilter: number | null = null;
	if (all) {
		if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');
	} else if (userIdParam !== null) {
		const targetUserId = Number(userIdParam);
		if (targetUserId !== locals.user.id && locals.user.role !== 'administrator') {
			throw error(403, 'Forbidden');
		}
		userIdFilter = targetUserId;
	} else {
		userIdFilter = locals.user.id;
	}

	const rows = await db
		.select({
			id: notes.id,
			userId: notes.userId,
			title: notes.title,
			content: notes.content,
			createdAt: notes.createdAt,
			updatedAt: notes.updatedAt,
			ownerUsername: users.username,
			ownerName: users.name,
			itemCount: sql<number>`cast(count(${noteItems.id}) as unsigned)`
		})
		.from(notes)
		.leftJoin(noteItems, eq(noteItems.noteId, notes.id))
		.leftJoin(users, eq(users.id, notes.userId))
		.where(userIdFilter === null ? undefined : eq(notes.userId, userIdFilter))
		.groupBy(notes.id, users.username, users.name)
		.orderBy(asc(notes.updatedAt));

	return json({ notes: rows.map((r) => ({ ...r, itemCount: Number(r.itemCount) })) });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const body = await request.json().catch(() => ({}));
	const title = typeof body.title === 'string' ? body.title : 'Untitled';
	const content = typeof body.content === 'string' ? body.content : '';

	let ownerId = locals.user.id;
	if (typeof body.userId === 'number' && body.userId !== locals.user.id) {
		if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');
		ownerId = body.userId;
	}

	const [note] = await db
		.insert(notes)
		.values({ userId: ownerId, title, content })
		.$returningId();

	const [created] = await db
		.select()
		.from(notes)
		.where(eq(notes.id, note.id))
		.limit(1);

	return json({ note: created });
};
