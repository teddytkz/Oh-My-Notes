import { json, error } from '@sveltejs/kit';
import { asc, eq, sql } from 'drizzle-orm';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { notes, noteItems } from '$lib/server/db/schema';

async function getOwnedNote(locals: App.Locals, noteId: number) {
	if (!locals.user) throw error(401, 'Unauthorized');
	const [note] = await db.select().from(notes).where(eq(notes.id, noteId)).limit(1);
	if (!note || (note.userId !== locals.user.id && locals.user.role !== 'administrator')) {
		throw error(404, 'Not found');
	}
	return note;
}

export const GET: RequestHandler = async ({ locals, params }) => {
	const noteId = Number(params.noteId);
	if (Number.isNaN(noteId)) throw error(400, 'Invalid note id');

	await getOwnedNote(locals, noteId);

	const items = await db
		.select()
		.from(noteItems)
		.where(eq(noteItems.noteId, noteId))
		.orderBy(asc(noteItems.createdAt));

	return json({ items });
};

const MAX_SIZE = 10 * 1024 * 1024;
const MAX_USER_STORAGE = 100 * 1024 * 1024; // 100MB per user

const ALLOWED_MIMES = new Map<string, string[]>([
	['image/png', ['.png']],
	['image/jpeg', ['.jpg', '.jpeg']],
	['image/gif', ['.gif']],
	['image/webp', ['.webp']],
	['application/pdf', ['.pdf']]
]);

const MAGIC_BYTES = new Map<string, Uint8Array[]>([
	['image/png', [new Uint8Array([0x89, 0x50, 0x4e, 0x47])]],
	['image/jpeg', [new Uint8Array([0xff, 0xd8, 0xff])]],
	[
		'image/gif',
		[
			new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]),
			new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
		]
	],
	['image/webp', [new Uint8Array([0x52, 0x49, 0x46, 0x46])]],
	['application/pdf', [new Uint8Array([0x25, 0x50, 0x44, 0x46])]]
]);

function validateMagicBytes(buffer: ArrayBuffer, declaredType: string): boolean {
	const signatures = MAGIC_BYTES.get(declaredType);
	if (!signatures) return false;
	const bytes = new Uint8Array(buffer);

	// Special case: WebP requires RIFF header (0-3) AND WEBP signature (8-11)
	// AVI/WAV also start with RIFF, so the 4-byte check alone is insufficient.
	if (declaredType === 'image/webp') {
		return (
			bytes.length >= 12 &&
			bytes[0] === 0x52 &&
			bytes[1] === 0x49 &&
			bytes[2] === 0x46 &&
			bytes[3] === 0x46 &&
			bytes[8] === 0x57 &&
			bytes[9] === 0x45 &&
			bytes[10] === 0x42 &&
			bytes[11] === 0x50
		);
	}

	return signatures.some(
		(sig) => sig.length <= bytes.length && sig.every((byte, i) => bytes[i] === byte)
	);
}

export const POST: RequestHandler = async ({ locals, params, request }) => {
	const noteId = Number(params.noteId);
	if (Number.isNaN(noteId)) throw error(400, 'Invalid note id');

	const note = await getOwnedNote(locals, noteId);

	const formData = await request.formData();
	const content =
		typeof formData.get('content') === 'string' ? (formData.get('content') as string).trim() : '';
	const file = formData.get('file');

	if (!content && !file) throw error(400, 'Content or file is required');

	let attachment:
		| {
				attachmentFilename: string;
				attachmentMimeType: string;
				attachmentSize: number;
				attachmentPath: string;
		  }
		| undefined;

	if (file && file instanceof File) {
		if (file.size > MAX_SIZE) throw error(400, 'File exceeds 10MB limit');

		// Check user's total storage before accepting
		const [usageResult] = await db
			.select({ total: sql<number>`COALESCE(SUM(${noteItems.attachmentSize}), 0)` })
			.from(noteItems)
			.innerJoin(notes, eq(noteItems.noteId, notes.id))
			.where(eq(notes.userId, note.userId));

		// mysql2 returns SUM() as a string — coerce before arithmetic
		if (Number(usageResult?.total ?? 0) + file.size > MAX_USER_STORAGE) {
			throw error(400, 'Storage quota exceeded (100MB per user)');
		}

		const buffer = await file.arrayBuffer();

		// Validate magic bytes BEFORE trusting the client-declared MIME type
		if (!validateMagicBytes(buffer, file.type)) {
			throw error(400, 'File content does not match declared type');
		}

		const allowedExts = ALLOWED_MIMES.get(file.type);
		const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
		if (!allowedExts || !allowedExts.includes(ext)) {
			throw error(400, 'File type not allowed');
		}

		// Sanitize filename for storage/display
		const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 255);

		const dir = `uploads/${note.userId}/${note.id}`;
		const filename = `${randomUUID()}${ext}`;
		try {
			await mkdir(dir, { recursive: true });
			await writeFile(`${dir}/${filename}`, Buffer.from(buffer));
		} catch (e) {
			console.error('Failed to save attachment', e);
			throw error(500, 'Failed to save attachment');
		}

		attachment = {
			attachmentFilename: sanitizedName,
			attachmentMimeType: file.type,
			attachmentSize: file.size,
			attachmentPath: `/uploads/${note.userId}/${note.id}/${filename}`
		};
	}

	const [inserted] = await db
		.insert(noteItems)
		.values({ noteId, content, ...attachment })
		.$returningId();

	const [item] = await db.select().from(noteItems).where(eq(noteItems.id, inserted.id)).limit(1);

	return json({ item });
};
