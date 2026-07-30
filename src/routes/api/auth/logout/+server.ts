import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { clearAuthCookies, getRefreshTokenCookie } from '$lib/server/auth';
import { revokeSession } from '$lib/server/sessions';

export const POST: RequestHandler = async ({ cookies }) => {
	const refreshToken = getRefreshTokenCookie(cookies);
	if (refreshToken) await revokeSession(refreshToken);
	clearAuthCookies(cookies);
	return json({ success: true });
};
