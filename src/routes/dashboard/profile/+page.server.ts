import { redirect } from "@sveltejs/kit";
import { getUserProfile } from "$lib/server/users";
import { listSessionsWithCurrent } from "$lib/server/sessions";
import { getRefreshTokenCookie } from "$lib/server/auth";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, cookies }) => {
	if (!locals.user) throw redirect(307, "/login");

	const profile = await getUserProfile(locals.user.id);
	if (!profile) throw redirect(307, "/login");

	const sessions = await listSessionsWithCurrent(profile.id, getRefreshTokenCookie(cookies));

	return {
		profile: {
			id: profile.id,
			username: profile.username,
			name: profile.name,
			email: profile.email,
			createdAt: profile.createdAt,
			updatedAt: profile.updatedAt
		},
		sessions
	};
};
