import { mysqlTable, int, varchar, text, timestamp } from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
	id: int('id').autoincrement().primaryKey(),
	email: varchar('email', { length: 255 }).notNull().unique(),
	passwordHash: varchar('password_hash', { length: 255 }).notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull()
});

export type User = typeof users.$inferSelect;

export const notes = mysqlTable('notes', {
	id: int('id').autoincrement().primaryKey(),
	userId: int('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	title: varchar('title', { length: 255 }).notNull().default('Untitled'),
	content: text('content').notNull().default(''),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull()
});

export type Note = typeof notes.$inferSelect;

export const noteItems = mysqlTable('note_items', {
	id: int('id').autoincrement().primaryKey(),
	noteId: int('note_id')
		.notNull()
		.references(() => notes.id, { onDelete: 'cascade' }),
	content: text('content').notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull()
});

export type NoteItem = typeof noteItems.$inferSelect;
