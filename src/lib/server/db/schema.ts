import { mysqlTable, int, varchar, text, timestamp, mysqlEnum } from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
	id: int('id').autoincrement().primaryKey(),
	username: varchar('username', { length: 32 }).notNull().unique(),
	name: varchar('name', { length: 255 }).notNull().default(''),
	email: varchar('email', { length: 255 }).notNull().unique(),
	passwordHash: varchar('password_hash', { length: 255 }).notNull(),
	role: mysqlEnum('role', ['administrator', 'user']).notNull().default('user'),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull()
});

export type User = typeof users.$inferSelect;
export type Role = User['role'];

export const sessions = mysqlTable('sessions', {
	id: int('id').autoincrement().primaryKey(),
	userId: int('user_id').notNull(),
	refreshTokenHash: varchar('refresh_token_hash', { length: 64 }).notNull().unique(),
	userAgent: varchar('user_agent', { length: 512 }),
	expiresAt: timestamp('expires_at').notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull()
});

export type Session = typeof sessions.$inferSelect;

export const notes = mysqlTable('notes', {
	id: int('id').autoincrement().primaryKey(),
	userId: int('user_id').notNull(),
	title: varchar('title', { length: 255 }).notNull().default('Untitled'),
	content: text('content').notNull().default(''),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull()
});

export type Note = typeof notes.$inferSelect;

export const noteItems = mysqlTable('note_items', {
	id: int('id').autoincrement().primaryKey(),
	noteId: int('note_id').notNull(),
	content: text('content').notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	attachmentFilename: varchar('attachment_filename', { length: 255 }),
	attachmentMimeType: varchar('attachment_mime_type', { length: 100 }),
	attachmentSize: int('attachment_size'),
	attachmentPath: varchar('attachment_path', { length: 500 })
});

export type NoteItem = typeof noteItems.$inferSelect;
