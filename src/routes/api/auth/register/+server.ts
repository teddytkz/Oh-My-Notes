import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { hashPassword, signAccessToken, setAuthCookies } from '$lib/server/auth';
import { createSession } from '$lib/server/sessions';
import { generateUniqueUsername } from '$lib/server/users';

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
	const username = await generateUniqueUsername(email);
	const [user] = await db.insert(users).values({ email, passwordHash, username }).$returningId();

	const accessToken = await signAccessToken({ id: user.id, email });
	const refreshToken = await createSession(user.id, request.headers.get('user-agent'));
	setAuthCookies(cookies, accessToken, refreshToken);
	return json({ user: { id: user.id, email } });
};
