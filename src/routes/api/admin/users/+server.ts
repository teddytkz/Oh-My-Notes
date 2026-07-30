import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users, type Role } from '$lib/server/db/schema';
import { hashPassword } from '$lib/server/auth';
import { validateUsername, generateUniqueUsername, listAllUsers } from '$lib/server/users';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) throw error(401, 'Unauthorized');
	if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');

	return json({ users: await listAllUsers() });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) throw error(401, 'Unauthorized');
	if (locals.user.role !== 'administrator') throw error(403, 'Forbidden');

	const body = await request.json().catch(() => ({}));
	const { email, password, username, name, role } = body;

	if (typeof email !== 'string' || typeof password !== 'string') {
		throw error(400, 'Email and password are required');
	}
	if (!EMAIL_RE.test(email)) throw error(400, 'Invalid email');
	if (password.length < 8) throw error(400, 'Password must be at least 8 characters');
	if (role !== undefined && role !== 'administrator' && role !== 'user') {
		throw error(400, 'Invalid role');
	}
	const finalRole: Role = role ?? 'user';

	const [existingEmail] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.email, email))
		.limit(1);
	if (existingEmail) throw error(409, 'Email already registered');

	let finalUsername: string;
	if (username !== undefined) {
		if (typeof username !== 'string') throw error(400, 'Invalid username');
		const normalized = username.trim().toLowerCase();
		const invalid = validateUsername(normalized);
		if (invalid) throw error(400, invalid);

		const [existingUsername] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.username, normalized))
			.limit(1);
		if (existingUsername) throw error(409, 'Username already taken');

		finalUsername = normalized;
	} else {
		finalUsername = await generateUniqueUsername(email);
	}

	const passwordHash = await hashPassword(password);
	const [inserted] = await db
		.insert(users)
		.values({
			email,
			passwordHash,
			username: finalUsername,
			name: typeof name === 'string' ? name : '',
			role: finalRole
		})
		.$returningId();

	const [created] = await db.select().from(users).where(eq(users.id, inserted.id)).limit(1);
	if (!created) throw error(500, 'Failed to create user');

	return json({
		user: {
			id: created.id,
			username: created.username,
			name: created.name,
			email: created.email,
			role: created.role,
			createdAt: created.createdAt
		}
	});
};
