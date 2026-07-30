import type { Handle } from '@sveltejs/kit';
import { verifySession } from '$lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get('session');
	if (token) {
		const user = await verifySession(token);
		if (user) event.locals.user = user;
	}
	return resolve(event);
};
