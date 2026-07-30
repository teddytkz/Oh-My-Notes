import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { verifyPassword, hashPassword } from '$lib/server/auth';

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const { oldPassword, newPassword } = await request.json().catch(() => ({}));
	if (typeof oldPassword !== 'string' || typeof newPassword !== 'string') {
		throw error(400, 'Current and new password are required');
	}
	if (newPassword.length < 8) throw error(400, 'New password must be at least 8 characters');

	const [user] = await db.select().from(users).where(eq(users.id, locals.user.id)).limit(1);
	if (!user) throw error(404, 'User not found');

	if (!(await verifyPassword(oldPassword, user.passwordHash))) {
		throw error(401, 'Current password is incorrect');
	}

	const passwordHash = await hashPassword(newPassword);
	await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));

	return json({ success: true });
};
