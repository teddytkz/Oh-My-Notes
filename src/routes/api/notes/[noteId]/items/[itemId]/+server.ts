import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteItems } from '$lib/server/db/schema';

const MAX_CONTENT_LENGTH = 65535; // MySQL TEXT column limit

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

async function getOwnedItem(locals: App.Locals, noteId: number, itemId: number) {
	await getOwnedNote(locals, noteId);
	const [item] = await db
		.select()
		.from(noteItems)
		.where(eq(noteItems.id, itemId))
		.limit(1);
	if (!item || item.noteId !== noteId) throw error(404, 'Not found');
	return item;
}

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const noteId = Number(params.noteId);
	const itemId = Number(params.itemId);
	if (Number.isNaN(noteId) || Number.isNaN(itemId)) throw error(400, 'Invalid note or item id');

	const item = await getOwnedItem(locals, noteId, itemId);

	const body = await request.json().catch(() => ({}));
	if (typeof body.content !== 'string' || !body.content.trim()) {
		throw error(400, 'Content is required');
	}
	if (body.content.length > MAX_CONTENT_LENGTH) {
		throw error(413, 'Content exceeds maximum length (64KB)');
	}

	await db.update(noteItems).set({ content: body.content }).where(eq(noteItems.id, item.id));

	const [updated] = await db
		.select()
		.from(noteItems)
		.where(eq(noteItems.id, item.id))
		.limit(1);

	return json({ item: updated });
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	const noteId = Number(params.noteId);
	const itemId = Number(params.itemId);
	if (Number.isNaN(noteId) || Number.isNaN(itemId)) throw error(400, 'Invalid note or item id');

	const item = await getOwnedItem(locals, noteId, itemId);

	await db.delete(noteItems).where(eq(noteItems.id, item.id));

	if (item.attachmentPath) {
		const uploadsDir = resolve('uploads');
		const filePath = item.attachmentPath.replace(/^\/+/, '');
		const resolved = resolve(filePath);
		
		if (!resolved.startsWith(uploadsDir)) {
			console.error('[SECURITY] Path traversal attempt blocked:', filePath);
			throw error(500, 'Invalid file path');
		}
		
		try {
			await unlink(resolved);
		} catch (e) {
			console.error('Failed to delete attachment file', resolved, e);
		}
	}

	return new Response(null, { status: 204 });
};
