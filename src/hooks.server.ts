import type { Handle } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';
import {
	verifyAccessToken,
	signAccessToken,
	setAuthCookies,
	clearAuthCookies,
	getAccessTokenCookie,
	getRefreshTokenCookie
} from '$lib/server/auth';
import { rotateSession } from '$lib/server/sessions';

export const handle: Handle = async ({ event, resolve }) => {
	// CSRF protection for state-changing methods
	if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(event.request.method)) {
		const origin = event.request.headers.get('origin');
		const host = event.request.headers.get('host');
		if (origin && origin !== `${event.url.protocol}//${host}`) {
			throw error(403, 'CSRF validation failed');
		}
	}

	const accessToken = getAccessTokenCookie(event.cookies);
	let user = accessToken ? await verifyAccessToken(accessToken) : null;

	if (!user) {
		const refreshToken = getRefreshTokenCookie(event.cookies);
		if (refreshToken) {
			const rotated = await rotateSession(refreshToken, event.request.headers.get('user-agent'));
			if (rotated) {
				user = rotated.user;
				const newAccessToken = await signAccessToken(rotated.user);
				setAuthCookies(event.cookies, newAccessToken, rotated.refreshToken);
			} else {
				clearAuthCookies(event.cookies);
			}
		}
	}

	if (user) event.locals.user = user;

	const response = await resolve(event);

	// Security headers — don't clobber a stricter CSP or frame policy set by a
	// specific endpoint (e.g. file-serving endpoint uses "default-src 'none'; sandbox;")
	response.headers.set('X-Content-Type-Options', 'nosniff');
	if (!response.headers.has('X-Frame-Options')) {
		response.headers.set('X-Frame-Options', 'DENY');
	}
	if (!response.headers.has('Content-Security-Policy')) {
		response.headers.set(
			'Content-Security-Policy',
			"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;"
		);
	}

	return response;
};
