import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { Cookies } from '@sveltejs/kit';

const COOKIE = 'session';
const secret = new TextEncoder().encode(process.env.SESSION_SECRET!);

export type SessionUser = { id: number; email: string };

export async function hashPassword(password: string): Promise<string> {
	return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
	return bcrypt.compare(password, hash);
}

export async function signSession(user: SessionUser): Promise<string> {
	return new SignJWT({ id: user.id, email: user.email })
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt()
		.setExpirationTime('7d')
		.sign(secret);
}

export async function verifySession(token: string): Promise<SessionUser | null> {
	try {
		const { payload } = await jwtVerify(token, secret);
		if (typeof payload.id === 'number' && typeof payload.email === 'string') {
			return { id: payload.id, email: payload.email };
		}
		return null;
	} catch {
		return null;
	}
}

export function setSessionCookie(cookies: Cookies, token: string): void {
	cookies.set(COOKIE, token, {
		httpOnly: true,
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production',
		path: '/',
		maxAge: 60 * 60 * 24 * 7
	});
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(COOKIE, { path: '/' });
}
