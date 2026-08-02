<script lang="ts">
	import { FileText, MoreVertical, Paperclip, RotateCcw, Send, X, ZoomIn, ZoomOut } from "@lucide/svelte";
	import { page } from "$app/state";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as Breadcrumb from "$lib/components/ui/breadcrumb/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import { Separator } from "$lib/components/ui/separator/index.js";
	import { Button } from "$lib/components/ui/button/index.js";
	import { notesStore, type NoteItem } from "$lib/notes.svelte.js";
	import { tick } from "svelte";
	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();

	let message = $state("");
	let sending = $state(false);
	let editingItem = $state<NoteItem | null>(null);
	let editContent = $state("");
	let editSaving = $state(false);
	let deletingItem = $state<NoteItem | null>(null);
	let deletePending = $state(false);
	let scrollContainer: HTMLDivElement | undefined = $state();
	let fileInput: HTMLInputElement | undefined = $state();
	let selectedFile = $state<File | null>(null);
	let previewUrl = $state<string | null>(null);
	let previewItem = $state<NoteItem | null>(null);
	let dragOver = $state(false);
	let dragError = $state<string | null>(null);

	$effect(() => {
		if (selectedFile && selectedFile.type.startsWith("image/")) {
			previewUrl = URL.createObjectURL(selectedFile);
		} else {
			previewUrl = null;
		}

		return () => {
			if (previewUrl) URL.revokeObjectURL(previewUrl);
		};
	});

	$effect(() => {
		const idNote = Number(page.params.idNote);
		if (Number.isNaN(idNote)) return;

		const notes = notesStore.notes;
		const loading = notesStore.loading;

		if (!notes.length && !loading) {
			notesStore.load();
		} else if (notes.length && !loading) {
			const note = notes.find((n) => n.id === idNote);
			if (note && notesStore.selected?.id !== idNote) {
				// Clear dialog state before switching notes
				editingItem = null;
				deletingItem = null;
				notesStore.select(note);
			}
		}
	});

	$effect(() => {
		const len = notesStore.items.length;
		if (len === 0 || !notesStore.selected) return;

		tick().then(() => {
			if (scrollContainer) {
				scrollContainer.scrollTop = scrollContainer.scrollHeight;
			}
		});
	});

	async function send() {
		const text = message.trim();
		if ((!text && !selectedFile) || !notesStore.selected || sending) return;
		sending = true;
		notesStore.error = "";
		try {
			if (selectedFile) {
				const formData = new FormData();
				if (text) formData.append("content", text);
				formData.append("file", selectedFile);
				await notesStore.addItem(notesStore.selected.id, formData);
			} else {
				await notesStore.addItem(notesStore.selected.id, text);
			}
			message = "";
			if (fileInput) fileInput.value = "";
			selectedFile = null;
		} catch (e) {
			notesStore.error = e instanceof Error ? e.message : "Something went wrong";
		} finally {
			sending = false;
		}
	}

	const MAX_FILE_SIZE = 10 * 1024 * 1024; // mirrors server limit in api/notes/[noteId]/items/+server.ts
	const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"];

	function setFile(file: File | null | undefined) {
		if (!file) return;
		if (!ALLOWED_TYPES.includes(file.type)) {
			dragError = `${file.name}: unsupported type (png, jpeg, gif, webp, pdf only)`;
			return;
		}
		if (file.size > MAX_FILE_SIZE) {
			dragError = `${file.name}: exceeds 10MB limit`;
			return;
		}
		dragError = null;
		selectedFile = file;
		if (fileInput) fileInput.value = "";
	}

	function handleFileSelect() {
		setFile(fileInput?.files?.[0]);
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
		dragOver = true;
	}

	function handleDragLeave(e: DragEvent) {
		e.preventDefault();
		if (e.target === e.currentTarget) dragOver = false;
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		dragOver = false;
		setFile(e.dataTransfer?.files?.[0]);
	}

	function handlePaste(e: ClipboardEvent) {
		const file = Array.from(e.clipboardData?.items ?? []).find(
			(i) => i.kind === "file" && i.type.startsWith("image/")
		)?.getAsFile();
		if (!file) return;
		e.preventDefault();
		setFile(file);
	}

	function formatFileSize(bytes: number | null): string {
		if (bytes == null) return "";
		if (bytes < 1024) return `${bytes} B`;
		const kb = bytes / 1024;
		if (kb < 1024) return `${kb.toFixed(1)} KB`;
		return `${(kb / 1024).toFixed(1)} MB`;
	}

	// Files are served via the authenticated endpoint now
	function attachmentUrl(item: NoteItem): string {
		return `/api${item.attachmentPath}`;
	}

	function openPreview(item: NoteItem) {
		previewItem = item;
		imgScale = 1;
		imgTx = 0;
		imgTy = 0;
	}

	function openEditDialog(item: NoteItem) {
		editingItem = item;
		editContent = item.content;
	}

	async function handleSaveEdit() {
		if (!editingItem || !notesStore.selected || editSaving) return;
		const content = editContent.trim();
		if (!content) return;
		editSaving = true;
		try {
			await notesStore.updateItem(notesStore.selected.id, editingItem.id, content);
			editingItem = null;
		} catch {
			// error already surfaced via notesStore.error
		} finally {
			editSaving = false;
		}
	}

	function openDeleteDialog(item: NoteItem) {
		deletingItem = item;
	}

	async function handleConfirmDelete() {
		if (!deletingItem || !notesStore.selected || deletePending) return;
		deletePending = true;
		try {
			await notesStore.deleteItem(notesStore.selected.id, deletingItem.id);
			deletingItem = null;
		} catch {
			// error already surfaced via notesStore.error
		} finally {
			deletePending = false;
		}
	}

	// ---- image zoom/pan (native, no deps) ----
	const MIN_SCALE = 1;
	const MAX_SCALE = 8;
	let imgScale = $state(1);
	let imgTx = $state(0);
	let imgTy = $state(0);
	let dragging = $state(false);
	let previewImgEl = $state<HTMLImageElement | undefined>();
	let dragStartX = 0;
	let dragStartY = 0;
	let dragStartTx = 0;
	let dragStartTy = 0;

	function clampScale(s: number): number {
		return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
	}

	function zoomAt(cx: number, cy: number, factor: number) {
		const img = previewImgEl;
		if (!img) return;
		const s = imgScale;
		const next = clampScale(s * factor);
		if (next === s) return;
		const rect = img.getBoundingClientRect();
		// natural image point under cursor (origin 0 0, translate() scale())
		const px = (cx - rect.left) / s;
		const py = (cy - rect.top) / s;
		// T' = T + (s - next) * p keeps that point under the cursor
		imgTx = imgTx + (s - next) * px;
		imgTy = imgTy + (s - next) * py;
		imgScale = next;
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
		zoomAt(e.clientX, e.clientY, factor);
	}

	function zoomAtCenter(factor: number) {
		const img = previewImgEl;
		if (!img) return;
		const rect = img.getBoundingClientRect();
		zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
	}

	function onPointerDown(e: PointerEvent) {
		dragging = true;
		dragStartX = e.clientX;
		dragStartY = e.clientY;
		dragStartTx = imgTx;
		dragStartTy = imgTy;
		(e.currentTarget as HTMLElement | null)?.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		if (!dragging) return;
		imgTx = dragStartTx + e.clientX - dragStartX;
		imgTy = dragStartTy + e.clientY - dragStartY;
	}

	function endDrag(e: PointerEvent) {
		dragging = false;
		(e.currentTarget as HTMLElement | null)?.releasePointerCapture(e.pointerId);
	}

	function resetZoom() {
		imgScale = 1;
		imgTx = 0;
		imgTy = 0;
	}

	function toDate(d: Date | string): Date {
		return d instanceof Date ? d : new Date(d);
	}

	function dayKey(d: Date | string): string {
		const date = toDate(d);
		const y = date.getUTCFullYear();
		const m = String(date.getUTCMonth() + 1).padStart(2, "0");
		const day = String(date.getUTCDate()).padStart(2, "0");
		return `${y}-${m}-${day}`;
	}

	function formatDateSep(d: Date | string): string {
		const date = toDate(d);
		const today = new Date();
		const yesterday = new Date();
		yesterday.setUTCDate(today.getUTCDate() - 1);
		if (dayKey(date) === dayKey(today)) return "Today";
		if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
		return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(date);
	}

	function formatTime(d: Date | string): string {
		return toDate(d).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
	}
</script>

<div class="flex flex-1 min-h-0 flex-col overflow-hidden">
	<header class="flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
		<Sidebar.Trigger class="-ml-1" />
		<Separator orientation="vertical" class="mr-2 data-[orientation=vertical]:h-4" />
		<Breadcrumb.Root>
			<Breadcrumb.List>
				<Breadcrumb.Item>
					<Breadcrumb.Page>Notes</Breadcrumb.Page>
				</Breadcrumb.Item>
			</Breadcrumb.List>
		</Breadcrumb.Root>
	</header>

	<div bind:this={scrollContainer} class="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
		{#if notesStore.error}
			<p class="bg-destructive/10 px-4 py-2 text-sm text-destructive">{notesStore.error}</p>
		{/if}

		{#if !notesStore.selected}
			<div class="flex h-full items-center justify-center text-muted-foreground">
				Select or create a note
			</div>
		{:else if !notesStore.items.length}
			<div class="flex h-full items-center justify-center text-muted-foreground">
				<p class="text-sm">No messages yet. Send one below.</p>
			</div>
		{:else}
			<div class="space-y-3 px-4 py-4">
				{#each notesStore.items as item, i (item.id)}
					{#if i === 0 || dayKey(item.createdAt) !== dayKey(notesStore.items[i - 1].createdAt)}
						<div class="flex justify-center">
							<span
								class="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground"
							>{formatDateSep(item.createdAt)}</span>
						</div>
					{/if}
					<div class="group relative flex justify-start max-w-[80%] min-w-0">
						<div
							class="relative min-w-0 max-w-full rounded-2xl rounded-bl-none bg-emerald-100 px-3 py-2 text-sm text-emerald-950 shadow-sm before:pointer-events-none before:absolute before:-bottom-[2px] before:-left-[7px] before:h-[25px] before:w-5 before:rounded-br-[15px] before:bg-[inherit] before:content-[''] after:pointer-events-none after:absolute after:-bottom-[2px] after:-left-[10px] after:h-[25px] after:w-[10px] after:rounded-br-[10px] after:bg-background after:content-[''] dark:bg-emerald-900/60 dark:text-emerald-50"
						>
							<DropdownMenu.Root>
								<DropdownMenu.Trigger>
									{#snippet child({ props })}
										<Button
											{...props}
											variant="ghost"
											size="icon-sm"
											class="absolute top-2 right-2 z-10 size-6 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 rounded-full"
											aria-label="Message actions"
										>
											<MoreVertical class="size-4" />
										</Button>
									{/snippet}
								</DropdownMenu.Trigger>
								<DropdownMenu.Content align="end">
									<DropdownMenu.Item onclick={() => openEditDialog(item)}>Edit</DropdownMenu.Item>
									<DropdownMenu.Item
										variant="destructive"
										onclick={() => openDeleteDialog(item)}
									>Delete</DropdownMenu.Item>
								</DropdownMenu.Content>
							</DropdownMenu.Root>
							{#if item.content}
								<p class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
								>{item.content}</p>
							{/if}
							{#if item.attachmentPath}
								<button
									type="button"
									class="mt-2 flex w-full items-center gap-2 rounded-lg border border-emerald-700/15 bg-background p-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
									onclick={() => openPreview(item)}
								>
									{#if item.attachmentMimeType?.startsWith("image/")}
										<img
											src={attachmentUrl(item)}
											alt={item.attachmentFilename ?? "attachment"}
											class="size-16 shrink-0 rounded object-cover"
										/>
									{:else}
										<div class="flex size-16 shrink-0 items-center justify-center rounded bg-muted">
											<FileText class="size-8 text-muted-foreground" />
										</div>
									{/if}
									<span class="min-w-0 flex-1">
										<span class="block truncate text-sm font-medium"
										>{item.attachmentFilename}</span>
										<span class="block text-xs text-muted-foreground"
										>{formatFileSize(item.attachmentSize)}</span>
									</span>
								</button>
							{/if}
							<p
								class="mt-1 select-none text-left text-[10px] leading-none text-emerald-950/55 dark:text-emerald-50/60"
							>{formatTime(item.createdAt)}</p>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<form
		class="flex shrink-0 items-center gap-2 border-t bg-background px-4 py-4 pb-6 transition-shadow {dragOver
			? 'shadow-[inset_0_0_0_2px] shadow-ring'
			: ''}"
		onsubmit={(e) => {
			e.preventDefault();
			send();
		}}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
	>
		<input
			type="file"
			accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
			bind:this={fileInput}
			class="hidden"
			onchange={handleFileSelect}
		/>
		<div class="flex flex-1 flex-col">
			{#if dragOver}
				<div
					class="mb-2 flex items-center gap-2 rounded-lg border border-dashed border-ring bg-accent/50 p-2 text-sm text-muted-foreground"
				>
					Drop files here (png, jpeg, gif, webp, pdf)
				</div>
			{:else if dragError}
				<div class="mb-2 rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-sm text-destructive">
					{dragError}
				</div>
			{:else if selectedFile}
				<div class="mb-2 flex items-center gap-2 rounded-lg border bg-card p-2">
					{#if previewUrl}
						<img src={previewUrl} alt="preview" class="size-12 rounded object-cover" />
					{:else}
						<div class="flex size-12 items-center justify-center rounded bg-muted">
							<FileText class="size-6 text-muted-foreground" />
						</div>
					{/if}
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium">{selectedFile.name}</p>
						<p class="text-xs text-muted-foreground">{formatFileSize(selectedFile.size)}</p>
					</div>
					<button
						type="button"
						class="rounded p-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
						aria-label="Remove attachment"
						onclick={() => {
							selectedFile = null;
							if (fileInput) fileInput.value = "";
						}}
					>
						<X class="size-4" />
					</button>
				</div>
			{/if}
			<div class="flex gap-2">
				<textarea
					bind:value={message}
					placeholder="Type a message…"
					disabled={sending}
					onpaste={handlePaste}
					rows={1}
					class="flex-1 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-h-[22.5rem]"
					style="field-sizing: content"
				></textarea>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					class="shrink-0"
					aria-label="Attach file"
					disabled={sending}
					onclick={() => fileInput?.click()}
				>
					<Paperclip class="size-4" />
				</Button>
				<Button type="submit" disabled={sending || (!message.trim() && !selectedFile)}>
					<Send class="size-4" /> Send
				</Button>
			</div>
		</div>
	</form>
</div>

<Dialog.Root
	open={!!previewItem}
	onOpenChange={(open) => {
		if (!open) previewItem = null;
	}}
>
	<Dialog.Content class="w-[90vw] max-w-7xl">
		<Dialog.Header>
			<Dialog.Title>{previewItem?.attachmentFilename}</Dialog.Title>
		</Dialog.Header>
		<div class="overflow-hidden max-h-[70vh]">
			{#if previewItem?.attachmentMimeType?.startsWith("image/")}
				<div
					class="relative flex max-h-[70vh] items-center justify-center overflow-hidden"
					onwheel={onWheel}
				>
					<img
						bind:this={previewImgEl}
						src={attachmentUrl(previewItem)}
						alt={previewItem?.attachmentFilename ?? "attachment"}
						class="max-h-[70vh] max-w-full cursor-grab touch-none select-none active:cursor-grabbing"
						style="transform-origin: 0 0; transform: translate({imgTx}px, {imgTy}px) scale({imgScale});"
						ondblclick={resetZoom}
						onpointerdown={onPointerDown}
						onpointermove={onPointerMove}
						onpointerup={endDrag}
						onpointercancel={endDrag}
					/>
				</div>
			{:else if previewItem?.attachmentMimeType === "application/pdf"}
				<iframe src={attachmentUrl(previewItem)} class="h-[70vh] w-full" title="PDF preview"></iframe>
			{/if}
		</div>
		{#if previewItem?.attachmentMimeType?.startsWith("image/")}
			<div class="flex items-center justify-center gap-3">
				<Button
					type="button"
					variant="outline"
					size="icon-sm"
					disabled={imgScale <= MIN_SCALE}
					aria-label="Zoom out"
					onclick={() => zoomAtCenter(1 / 1.1)}
				>
					<ZoomOut class="size-4" />
				</Button>
				<span class="min-w-12 text-center text-xs text-muted-foreground tabular-nums">
					{Math.round(imgScale * 100)}%
				</span>
				<Button
					type="button"
					variant="outline"
					size="icon-sm"
					disabled={imgScale >= MAX_SCALE}
					aria-label="Zoom in"
					onclick={() => zoomAtCenter(1.1)}
				>
					<ZoomIn class="size-4" />
				</Button>
				<Button
					type="button"
					variant="outline"
					size="icon-sm"
					disabled={imgScale === 1 && imgTx === 0 && imgTy === 0}
					aria-label="Reset zoom"
					onclick={resetZoom}
				>
					<RotateCcw class="size-4" />
				</Button>
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root open={!!editingItem} onOpenChange={(open) => { if (!open) editingItem = null; }}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Edit Message</Dialog.Title>
		</Dialog.Header>
		<textarea
			bind:value={editContent}
			rows={4}
			class="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
		></textarea>
		<Dialog.Footer>
			<Button
				variant="outline"
				disabled={editSaving}
				onclick={() => { editingItem = null; }}
			>Cancel</Button>
			<Button disabled={editSaving || !editContent.trim()} onclick={handleSaveEdit}
			>{editSaving ? "Saving…" : "Save"}</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root open={!!deletingItem} onOpenChange={(open) => { if (!open) deletingItem = null; }}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete Message</Dialog.Title>
			<Dialog.Description>This action cannot be undone.</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" disabled={deletePending} onclick={() => { deletingItem = null; }}
			>Cancel</Button>
			<Button variant="destructive" disabled={deletePending} onclick={handleConfirmDelete}
			>{deletePending ? "Deleting…" : "Delete"}</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
