import { redirect } from "@sveltejs/kit";
import { getUserProfile, listAllUsers } from "$lib/server/users";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(307, "/login");
	}

	const profile = await getUserProfile(locals.user.id);
	if (!profile) throw redirect(307, "/login");

	return {
		user: {
			id: profile.id,
			username: profile.username,
			name: profile.name,
			email: profile.email,
			role: profile.role
		},
		adminUsers: profile.role === "administrator" ? await listAllUsers() : []
	};
};
