import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { hashPassword, signSession, setSessionCookie } from '$lib/server/auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const POST: RequestHandler = async ({ request, cookies }) => {
	const { email, password } = await request.json().catch(() => ({}));
	if (typeof email !== 'string' || typeof password !== 'string') {
		throw error(400, 'Email and password are required');
	}
	if (!EMAIL_RE.test(email)) throw error(400, 'Invalid email');
	if (password.length < 8) throw error(400, 'Password must be at least 8 characters');

	const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
	if (existing.length) throw error(409, 'Email already registered');

	const passwordHash = await hashPassword(password);
	const [user] = await db.insert(users).values({ email, passwordHash }).$returningId();

	const token = await signSession({ id: user.id, email });
	setSessionCookie(cookies, token);
	return json({ user: { id: user.id, email } });
};
