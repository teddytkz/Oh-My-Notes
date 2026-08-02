export type Note = {
	id: number;
	userId: number;
	title: string;
	content: string;
	createdAt: string;
	updatedAt: string;
	itemCount?: number;
	ownerUsername?: string | null;
	ownerName?: string | null;
};

export type NoteItem = {
	id: number;
	noteId: number;
	content: string;
	createdAt: string;
	attachmentFilename: string | null;
	attachmentMimeType: string | null;
	attachmentSize: number | null;
	attachmentPath: string | null;
};

class NotesStore {
	notes = $state<Note[]>([]);
	selected = $state<Note | null>(null);
	items = $state<NoteItem[]>([]);
	loading = $state(false);
	error = $state("");
	viewUserId = $state<number | "all" | null>(null);

	async load() {
		this.loading = true;
		this.error = "";
		try {
			const url =
				this.viewUserId === "all"
					? "/api/notes?all=1"
					: typeof this.viewUserId === "number"
						? `/api/notes?userId=${this.viewUserId}`
						: "/api/notes";
			const res = await fetch(url);
			if (!res.ok) throw new Error("Failed to load notes");
			const body = (await res.json()) as { notes: Note[] };
			this.notes = body.notes;
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		} finally {
			this.loading = false;
		}
	}

	async select(note: Note) {
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${note.id}`);
			if (!res.ok) throw new Error("Failed to load note");
			const body = (await res.json()) as { note: Note };
			this.selected = body.note;
			this.items = [];
			await this.loadItems(note.id);
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		}
	}

	async loadItems(noteId: number) {
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${noteId}/items`);
			if (!res.ok) throw new Error("Failed to load items");
			const body = (await res.json()) as { items: NoteItem[] };
			this.items = body.items;
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		}
	}

	async addItem(noteId: number, contentOrFormData: string | FormData) {
		this.error = "";
		try {
			const isFormData = contentOrFormData instanceof FormData;
			const res = await fetch(`/api/notes/${noteId}/items`, {
				method: "POST",
				headers: isFormData ? {} : { "content-type": "application/json" },
				body: isFormData ? contentOrFormData : JSON.stringify({ content: contentOrFormData }),
			});
			if (!res.ok) {
				let msg = "Failed to add item";
				try {
					const body = (await res.json()) as { message?: string };
					if (body.message) msg = body.message;
				} catch {}
				throw new Error(msg);
			}
			const body = (await res.json()) as { item: NoteItem };
			this.items = [...this.items, body.item];
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
			throw e;
		}
	}

	async updateItem(noteId: number, itemId: number, content: string) {
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${noteId}/items/${itemId}`, {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ content }),
			});
			if (!res.ok) {
				let msg = "Failed to update item";
				try {
					const body = (await res.json()) as { message?: string };
					if (body.message) msg = body.message;
				} catch {}
				throw new Error(msg);
			}
			const body = (await res.json()) as { item: NoteItem };
			this.items = this.items.map((i) => (i.id === itemId ? body.item : i));
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
			throw e;
		}
	}

	async deleteItem(noteId: number, itemId: number) {
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${noteId}/items/${itemId}`, {
				method: "DELETE",
			});
			if (!res.ok) {
				let msg = "Failed to delete item";
				try {
					const body = (await res.json()) as { message?: string };
					if (body.message) msg = body.message;
				} catch {}
				throw new Error(msg);
			}
			this.items = this.items.filter((i) => i.id !== itemId);
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
			throw e;
		}
	}

	async create(title?: string) {
		this.error = "";
		try {
			const res = await fetch("/api/notes", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					title: title?.trim() || "Untitled",
					...(typeof this.viewUserId === "number" ? { userId: this.viewUserId } : {}),
				}),
			});
			if (!res.ok) throw new Error("Failed to create note");
			const body = (await res.json()) as { note: Note };
			this.notes = [...this.notes, body.note];
			this.selected = body.note;
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		}
	}

	async rename(noteId: number, title: string) {
		const t = title.trim();
		if (!t) return;
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${noteId}`, {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ title: t }),
			});
			if (!res.ok) throw new Error("Failed to rename note");
			const body = (await res.json()) as { note: Note };
			this.notes = this.notes.map((n) => (n.id === noteId ? body.note : n));
			if (this.selected?.id === noteId) this.selected = body.note;
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		}
	}

	async delete(noteId: number) {
		this.error = "";
		try {
			const res = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
			if (!res.ok) throw new Error("Failed to delete note");
			this.notes = this.notes.filter((n) => n.id !== noteId);
			if (this.selected?.id === noteId) {
				this.selected = null;
				this.items = [];
			}
		} catch (e) {
			this.error = e instanceof Error ? e.message : "Something went wrong";
		}
	}

	setViewUser(v: number | "all") {
		this.viewUserId = v;
		this.selected = null;
		this.items = [];
		this.load();
	}
}

export const notesStore = new NotesStore();
