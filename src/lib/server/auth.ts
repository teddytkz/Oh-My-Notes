import bcrypt from 'bcryptjs';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { SignJWT, jwtVerify } from 'jose';
import { randomBytes, createHash } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type { Role } from './db/schema';

const ACCESS_COOKIE = 'session';
const REFRESH_COOKIE = 'refresh_token';
const ACCESS_TOKEN_TTL = '15m';
const ACCESS_TOKEN_MAX_AGE = 60 * 15;
const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const secret = new TextEncoder().encode(process.env.SESSION_SECRET!);

export type SessionUser = { id: number; email: string; role: Role };

export async function hashPassword(password: string): Promise<string> {
	return argon2Hash(password);
}

// Existing accounts (e.g. the seed data) may still carry bcrypt hashes from
// before the argon2 migration, so fall back to bcrypt for those.
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
	if (hash.startsWith('$argon2')) return argon2Verify(hash, password);
	return bcrypt.compare(password, hash);
}

// Whether a stored hash should be upgraded to argon2 on next successful login.
export function needsRehash(hash: string): boolean {
	return !hash.startsWith('$argon2');
}

export async function signAccessToken(user: SessionUser): Promise<string> {
	return new SignJWT({ id: user.id, email: user.email, role: user.role })
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt()
		.setExpirationTime(ACCESS_TOKEN_TTL)
		.sign(secret);
}

export async function verifyAccessToken(token: string): Promise<SessionUser | null> {
	try {
		const { payload } = await jwtVerify(token, secret);
		if (
			typeof payload.id === 'number' &&
			typeof payload.email === 'string' &&
			(payload.role === 'administrator' || payload.role === 'user')
		) {
			return { id: payload.id, email: payload.email, role: payload.role as Role };
		}
		return null;
	} catch {
		return null;
	}
}

// Refresh tokens are high-entropy random values, so a fast deterministic hash
// (rather than bcrypt) is enough, and lets us look the session up by hash.
export function generateRefreshToken(): { token: string; hash: string; expiresAt: Date } {
	const token = randomBytes(32).toString('hex');
	return {
		token,
		hash: hashRefreshToken(token),
		expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE * 1000)
	};
}

export function hashRefreshToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

export function setAuthCookies(cookies: Cookies, accessToken: string, refreshToken: string): void {
	const shared = {
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: process.env.NODE_ENV === 'production',
		path: '/'
	};
	cookies.set(ACCESS_COOKIE, accessToken, { ...shared, maxAge: ACCESS_TOKEN_MAX_AGE });
	cookies.set(REFRESH_COOKIE, refreshToken, { ...shared, maxAge: REFRESH_TOKEN_MAX_AGE });
}

export function clearAuthCookies(cookies: Cookies): void {
	cookies.delete(ACCESS_COOKIE, { path: '/' });
	cookies.delete(REFRESH_COOKIE, { path: '/' });
}

export function getAccessTokenCookie(cookies: Cookies): string | undefined {
	return cookies.get(ACCESS_COOKIE);
}

export function getRefreshTokenCookie(cookies: Cookies): string | undefined {
	return cookies.get(REFRESH_COOKIE);
}
