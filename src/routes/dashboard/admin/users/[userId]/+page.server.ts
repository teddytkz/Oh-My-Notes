import { redirect, error } from "@sveltejs/kit";
import { getUserProfile } from "$lib/server/users";
import { listSessionsWithCurrent } from "$lib/server/sessions";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) throw redirect(307, "/login");
	if (locals.user.role !== "administrator") throw error(403, "Forbidden");

	const targetId = Number(params.userId);
	const profile = await getUserProfile(targetId);
	if (!profile) throw error(404, "User not found");

	const sessions = await listSessionsWithCurrent(targetId, null);

	return {
		profile: {
			id: profile.id,
			username: profile.username,
			name: profile.name,
			email: profile.email,
			role: profile.role,
			createdAt: profile.createdAt,
			updatedAt: profile.updatedAt
		},
		sessions
	};
};
