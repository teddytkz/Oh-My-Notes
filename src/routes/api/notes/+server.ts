import { json, error } from '@sveltejs/kit';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteItems } from '$lib/server/db/schema';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const rows = await db
		.select({
			id: notes.id,
			userId: notes.userId,
			title: notes.title,
			content: notes.content,
			createdAt: notes.createdAt,
			updatedAt: notes.updatedAt,
			itemCount: sql<number>`cast(count(${noteItems.id}) as unsigned)`
		})
		.from(notes)
		.leftJoin(noteItems, eq(noteItems.noteId, notes.id))
		.where(eq(notes.userId, locals.user.id))
		.groupBy(notes.id)
		.orderBy(asc(notes.updatedAt));

	return json({ notes: rows.map((r) => ({ ...r, itemCount: Number(r.itemCount) })) });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const body = await request.json().catch(() => ({}));
	const title = typeof body.title === 'string' ? body.title : 'Untitled';
	const content = typeof body.content === 'string' ? body.content : '';

	const [note] = await db
		.insert(notes)
		.values({ userId: locals.user.id, title, content })
		.$returningId();

	const [created] = await db
		.select()
		.from(notes)
		.where(eq(notes.id, note.id))
		.limit(1);

	return json({ note: created });
};
