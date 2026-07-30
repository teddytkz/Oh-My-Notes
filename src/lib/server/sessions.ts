import { and, desc, eq } from 'drizzle-orm';
import { db } from './db';
import { sessions, users, type Session } from './db/schema';
import { generateRefreshToken, hashRefreshToken, type SessionUser } from './auth';

export async function createSession(userId: number, userAgent?: string | null): Promise<string> {
	const { token, hash, expiresAt } = generateRefreshToken();
	await db.insert(sessions).values({ userId, refreshTokenHash: hash, userAgent, expiresAt });
	return token;
}

export async function revokeSession(refreshToken: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.refreshTokenHash, hashRefreshToken(refreshToken)));
}

// Verifies a refresh token against the DB and rotates it: the old session row
// is deleted and replaced with a new one, so a stolen/reused refresh token
// only works once.
export async function rotateSession(
	refreshToken: string,
	userAgent?: string | null
): Promise<{ user: SessionUser; refreshToken: string } | null> {
	const hash = hashRefreshToken(refreshToken);
	const [session] = await db
		.select({ id: sessions.id, userId: sessions.userId, expiresAt: sessions.expiresAt })
		.from(sessions)
		.where(eq(sessions.refreshTokenHash, hash))
		.limit(1);

	if (!session) return null;

	if (session.expiresAt.getTime() < Date.now()) {
		await db.delete(sessions).where(eq(sessions.id, session.id));
		return null;
	}

	const [user] = await db
		.select({ id: users.id, email: users.email, role: users.role })
		.from(users)
		.where(eq(users.id, session.userId))
		.limit(1);

	await db.delete(sessions).where(eq(sessions.id, session.id));
	if (!user) return null;

	const newRefreshToken = await createSession(user.id, userAgent);
	return { user, refreshToken: newRefreshToken };
}

export async function listSessions(userId: number): Promise<Session[]> {
	return db
		.select()
		.from(sessions)
		.where(eq(sessions.userId, userId))
		.orderBy(desc(sessions.createdAt));
}

export type SessionSummary = {
	id: number;
	userAgent: string | null;
	createdAt: Date;
	expiresAt: Date;
	current: boolean;
};

export async function listSessionsWithCurrent(
	userId: number,
	currentRefreshToken?: string | null
): Promise<SessionSummary[]> {
	const currentHash = currentRefreshToken ? hashRefreshToken(currentRefreshToken) : null;
	const rows = await listSessions(userId);
	return rows.map((s) => ({
		id: s.id,
		userAgent: s.userAgent,
		createdAt: s.createdAt,
		expiresAt: s.expiresAt,
		current: s.refreshTokenHash === currentHash
	}));
}

export async function revokeSessionById(userId: number, sessionId: number): Promise<void> {
	await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}
