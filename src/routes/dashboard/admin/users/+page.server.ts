import { redirect, error } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) throw redirect(307, "/login");
	if (locals.user.role !== "administrator") throw error(403, "Forbidden");
};
