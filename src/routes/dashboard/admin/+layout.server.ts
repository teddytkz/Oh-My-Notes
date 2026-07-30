import { redirect, error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) throw redirect(307, "/login");
	if (locals.user.role !== "administrator") throw error(403, "Forbidden");
};
