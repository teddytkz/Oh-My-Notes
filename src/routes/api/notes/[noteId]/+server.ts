import { json, error } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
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
	const note = await getOwnedNote(locals, Number(params.noteId));
	return json({ note });
};

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	await getOwnedNote(locals, Number(params.noteId));

	const body = await request.json().catch(() => ({}));
	const set: { title?: string; content?: string } = {};
	if (typeof body.title === 'string') set.title = body.title;
	if (typeof body.content === 'string') set.content = body.content;

	await db
		.update(notes)
		.set(set)
		.where(eq(notes.id, Number(params.noteId)));

	const [note] = await db
		.select()
		.from(notes)
		.where(eq(notes.id, Number(params.noteId)))
		.limit(1);

	return json({ note });
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const note = await getOwnedNote(locals, Number(params.noteId));
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)` })
		.from(noteItems)
		.where(eq(noteItems.noteId, note.id));
	if (count > 0) throw error(409, 'Note has items');
	await db.delete(notes).where(eq(notes.id, note.id));
	return json({ success: true });
};
