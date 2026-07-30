import { json, error } from '@sveltejs/kit';
import { eq, inArray } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users, notes, noteItems, sessions } from '$lib/server/db/schema';

export const DELETE: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) throw error(401, 'Unauthorized');
	if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');

	const targetUserId = Number(params.userId);
	if (Number.isNaN(targetUserId)) throw error(400, 'Invalid user id');
	if (targetUserId === locals.user.id) throw error(400, 'Cannot delete your own account');

	const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, targetUserId)).limit(1);
	if (!target) throw error(404, 'User not found');

	await db.transaction(async (tx) => {
		const targetNotes = await tx.select({ id: notes.id }).from(notes).where(eq(notes.userId, targetUserId));
		const noteIds = targetNotes.map((n) => n.id);
		if (noteIds.length > 0) {
			await tx.delete(noteItems).where(inArray(noteItems.noteId, noteIds));
		}
		await tx.delete(notes).where(eq(notes.userId, targetUserId));
		await tx.delete(sessions).where(eq(sessions.userId, targetUserId));
		await tx.delete(users).where(eq(users.id, targetUserId));
	});

	return json({ success: true });
};
