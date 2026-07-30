import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { revokeSessionById } from '$lib/server/sessions';

export const DELETE: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) throw error(401, 'Unauthorized');

	const sessionId = Number(params.sessionId);
	if (Number.isNaN(sessionId)) throw error(400, 'Invalid session id');

	await revokeSessionById(locals.user.id, sessionId);
	return json({ success: true });
};
