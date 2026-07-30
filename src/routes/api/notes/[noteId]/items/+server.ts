import { json, error } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteItems } from '$lib/server/db/schema';

async function getOwnedNote(locals: App.Locals, noteId: number) {
	if (!locals.user) throw error(401, 'Unauthorized');
	const [note] = await db
		.select()
		.from(notes)
		.where(eq(notes.id, noteId))
		.limit(1);
	if (!note || (note.userId !== locals.user.id && locals.user.role !== 'administrator')) {
		throw error(404, 'Not found');
	}
	return note;
}

export const GET: RequestHandler = async ({ locals, params }) => {
	const noteId = Number(params.noteId);
	if (Number.isNaN(noteId)) throw error(400, 'Invalid note id');

	await getOwnedNote(locals, noteId);

	const items = await db
		.select()
		.from(noteItems)
		.where(eq(noteItems.noteId, noteId))
		.orderBy(asc(noteItems.createdAt));

	return json({ items });
};

export const POST: RequestHandler = async ({ locals, params, request }) => {
	const noteId = Number(params.noteId);
	if (Number.isNaN(noteId)) throw error(400, 'Invalid note id');

	await getOwnedNote(locals, noteId);

	const body = await request.json().catch(() => ({}));
	const content = typeof body.content === 'string' ? body.content.trim() : '';
	if (!content) throw error(400, 'Content is required');

	const [inserted] = await db
		.insert(noteItems)
		.values({ noteId, content })
		.$returningId();

	const [item] = await db
		.select()
		.from(noteItems)
		.where(eq(noteItems.id, inserted.id))
		.limit(1);

	return json({ item });
};
