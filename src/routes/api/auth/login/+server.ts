import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import {
	verifyPassword,
	needsRehash,
	hashPassword,
	signAccessToken,
	setAuthCookies
} from '$lib/server/auth';
import { createSession } from '$lib/server/sessions';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const { email, password } = await request.json().catch(() => ({}));
	if (typeof email !== 'string' || typeof password !== 'string') {
		throw error(400, 'Email and password are required');
	}

	const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
	if (!user) throw error(401, 'Invalid credentials');
	if (!(await verifyPassword(password, user.passwordHash))) throw error(401, 'Invalid credentials');

	// Lazily upgrade legacy (bcrypt) hashes to argon2 on a successful login.
	if (needsRehash(user.passwordHash)) {
		const passwordHash = await hashPassword(password);
		await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));
	}

	const accessToken = await signAccessToken({ id: user.id, email: user.email, role: user.role });
	const refreshToken = await createSession(user.id, request.headers.get('user-agent'));
	setAuthCookies(cookies, accessToken, refreshToken);
	return json({ user: { id: user.id, email: user.email } });
};
