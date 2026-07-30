<script lang="ts">
	import { Send } from "@lucide/svelte";
	import { page } from "$app/state";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as Breadcrumb from "$lib/components/ui/breadcrumb/index.js";
	import { Separator } from "$lib/components/ui/separator/index.js";
	import { Button } from "$lib/components/ui/button/index.js";
	import { notesStore } from "$lib/notes.svelte.js";
	import { tick } from "svelte";
	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();

	let message = $state("");
	let sending = $state(false);
	let scrollContainer: HTMLDivElement | undefined = $state();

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
		if (!text || !notesStore.selected || sending) return;
		sending = true;
		notesStore.error = "";
		try {
			await notesStore.addItem(notesStore.selected.id, text);
			message = "";
		} catch (e) {
			notesStore.error = e instanceof Error ? e.message : "Something went wrong";
		} finally {
			sending = false;
		}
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
					<div class="flex justify-start max-w-[80%] min-w-0">
						<div
							class="relative min-w-0 max-w-full rounded-2xl rounded-bl-none bg-emerald-100 px-3 py-2 text-sm text-emerald-950 shadow-sm before:pointer-events-none before:absolute before:-bottom-[2px] before:-left-[7px] before:h-[25px] before:w-5 before:rounded-br-[15px] before:bg-[inherit] before:content-[''] after:pointer-events-none after:absolute after:-bottom-[2px] after:-left-[10px] after:h-[25px] after:w-[10px] after:rounded-br-[10px] after:bg-background after:content-[''] dark:bg-emerald-900/60 dark:text-emerald-50"
						>
							<p class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
							>{item.content}</p>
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
		class="flex shrink-0 items-center gap-2 border-t bg-background px-4 py-4 pb-6"
		onsubmit={(e) => {
			e.preventDefault();
			send();
		}}
	>
		<textarea
			bind:value={message}
			placeholder="Type a message…"
			disabled={sending}
			rows={1}
			class="flex-1 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 max-h-[22.5rem]"
			style="field-sizing: content"
		></textarea>
		<Button type="submit" disabled={sending || !message.trim()}>
			<Send class="size-4" /> Send
		</Button>
	</form>
</div>
