import type { Handle } from '@sveltejs/kit';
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
	return resolve(event);
};
