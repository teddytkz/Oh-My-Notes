import { asc, eq } from 'drizzle-orm';
import { db } from './db';
import { users, type User } from './db/schema';

const USERNAME_RE = /^[a-z0-9_.-]{3,32}$/;

function slugifyLocalPart(email: string): string {
	const local = email.split('@')[0].toLowerCase();
	const slug = local.replace(/[^a-z0-9_.-]/g, '').slice(0, 28);
	return slug || 'user';
}

// Derives a default username from the email's local part, appending a
// numeric suffix on collision so registration never has to ask for one.
export async function generateUniqueUsername(email: string): Promise<string> {
	const base = slugifyLocalPart(email);
	let candidate = base;
	let suffix = 1;
	while (true) {
		const [existing] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.username, candidate))
			.limit(1);
		if (!existing) return candidate;
		suffix += 1;
		candidate = `${base}-${suffix}`;
	}
}

export function validateUsername(username: string): string | null {
	if (!USERNAME_RE.test(username)) {
		return 'Username must be 3-32 characters (letters, numbers, ., _, -)';
	}
	return null;
}

export async function getUserProfile(id: number): Promise<User | undefined> {
	const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
	return user;
}

export async function updateUserProfile(
	id: number,
	data: { username?: string; name?: string }
): Promise<User> {
	await db.update(users).set(data).where(eq(users.id, id));
	const user = await getUserProfile(id);
	if (!user) throw new Error('User not found after update');
	return user;
}

export async function listAllUsers(): Promise<
	Pick<User, 'id' | 'username' | 'name' | 'email' | 'role' | 'createdAt'>[]
> {
	return db
		.select({
			id: users.id,
			username: users.username,
			name: users.name,
			email: users.email,
			role: users.role,
			createdAt: users.createdAt
		})
		.from(users)
		.orderBy(asc(users.username));
}
