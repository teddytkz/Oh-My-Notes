import { json, error } from '@sveltejs/kit';
import { and, eq, ne } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { validateUsername, updateUserProfile } from '$lib/server/users';

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const body = await request.json().catch(() => ({}));
	const data: { username?: string; name?: string } = {};

	if (body.username !== undefined) {
		if (typeof body.username !== 'string') throw error(400, 'Invalid username');
		const username = body.username.trim().toLowerCase();
		const invalid = validateUsername(username);
		if (invalid) throw error(400, invalid);

		const [existing] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.username, username), ne(users.id, locals.user.id)))
			.limit(1);
		if (existing) throw error(409, 'Username already taken');

		data.username = username;
	}

	if (body.name !== undefined) {
		if (typeof body.name !== 'string') throw error(400, 'Invalid name');
		data.name = body.name.trim().slice(0, 255);
	}

	if (Object.keys(data).length === 0) throw error(400, 'Nothing to update');

	const user = await updateUserProfile(locals.user.id, data);
	return json({
		user: {
			id: user.id,
			username: user.username,
			name: user.name,
			email: user.email,
			createdAt: user.createdAt,
			updatedAt: user.updatedAt
		}
	});
};
