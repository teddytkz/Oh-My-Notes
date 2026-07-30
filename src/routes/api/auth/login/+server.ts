import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { verifyPassword, signSession, setSessionCookie } from '$lib/server/auth';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const { email, password } = await request.json().catch(() => ({}));
	if (typeof email !== 'string' || typeof password !== 'string') {
		throw error(400, 'Email and password are required');
	}

	const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
	if (!user) throw error(401, 'Invalid credentials');
	if (!(await verifyPassword(password, user.passwordHash))) throw error(401, 'Invalid credentials');

	const token = await signSession({ id: user.id, email: user.email });
	setSessionCookie(cookies, token);
	return json({ user: { id: user.id, email: user.email } });
};
