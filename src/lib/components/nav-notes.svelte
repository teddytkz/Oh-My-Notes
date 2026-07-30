<script lang="ts">
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as DropdownMenu from "$lib/components/ui/dropdown-menu/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Input from "$lib/components/ui/input/index.js";
	import * as Label from "$lib/components/ui/label/index.js";
	import { useSidebar } from "$lib/components/ui/sidebar/index.js";
	import { notesStore } from "$lib/notes.svelte.js";
	import { goto } from "$app/navigation";
	import PlusIcon from "@lucide/svelte/icons/plus";
	import NotebookIcon from "@lucide/svelte/icons/notebook-pen";
	import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
	import PencilIcon from "@lucide/svelte/icons/pencil";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";

	const sidebar = useSidebar();

	type Mode = null | "create" | "rename";
	let dialogOpen = $state(false);
	let mode = $state<Mode>(null);
	let targetNote = $state<(typeof notesStore.notes)[number] | null>(null);
	let title = $state("");

	$effect(() => {
		if (!notesStore.notes.length && !notesStore.loading) notesStore.load();
	});

	function openCreate() {
		mode = "create";
		targetNote = null;
		title = "";
		dialogOpen = true;
	}

	function openRename(note: (typeof notesStore.notes)[number]) {
		mode = "rename";
		targetNote = note;
		title = note.title || "";
		dialogOpen = true;
	}

	async function submit() {
		if (mode === "create") {
			await notesStore.create(title);
			if (notesStore.selected)
				goto(`/dashboard/${notesStore.selected.userId}/${notesStore.selected.id}`);
		} else if (mode === "rename" && targetNote) {
			await notesStore.rename(targetNote.id, title);
		}
		dialogOpen = false;
	}
</script>

<Sidebar.Group class="group-data-[collapsible=icon]:hidden">
	<Sidebar.GroupLabel>Notes</Sidebar.GroupLabel>
	{#if notesStore.viewUserId !== "all"}
		<Sidebar.GroupAction onclick={openCreate} title="New note">
			<PlusIcon />
			<span class="sr-only">New note</span>
		</Sidebar.GroupAction>
	{/if}
	<Sidebar.Menu>
		{#each notesStore.notes as note (note.id)}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton isActive={notesStore.selected?.id === note.id}>
					{#snippet child({ props })}
						<a href={`/dashboard/${note.userId}/${note.id}`} {...props}>
							<NotebookIcon />
							<span>{note.title || "Untitled"}</span>
							{#if notesStore.viewUserId === "all"}
								<span class="ml-auto shrink-0 truncate text-xs text-muted-foreground">
									{note.ownerName || note.ownerUsername}
								</span>
							{/if}
						</a>
					{/snippet}
				</Sidebar.MenuButton>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Sidebar.MenuAction showOnHover {...props}>
								<EllipsisIcon />
								<span class="sr-only">More</span>
							</Sidebar.MenuAction>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						class="w-48"
						side={sidebar.isMobile ? "bottom" : "right"}
						align={sidebar.isMobile ? "end" : "start"}
					>
						<DropdownMenu.Item onclick={() => openRename(note)}>
							<PencilIcon class="text-muted-foreground" />
							<span>Rename</span>
						</DropdownMenu.Item>
						{#if note.itemCount && note.itemCount > 0}
							<DropdownMenu.Item disabled>
								<Trash2Icon class="text-muted-foreground" />
								<span>Has messages</span>
							</DropdownMenu.Item>
						{:else}
							<DropdownMenu.Item onclick={() => notesStore.delete(note.id)}>
								<Trash2Icon class="text-muted-foreground" />
								<span>Delete</span>
							</DropdownMenu.Item>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</Sidebar.MenuItem>
		{/each}
		{#if !notesStore.loading && !notesStore.notes.length}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton>
					<NotebookIcon />
					<span>No notes yet</span>
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		{/if}
	</Sidebar.Menu>
</Sidebar.Group>

<Dialog.Root bind:open={dialogOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{mode === "rename" ? "Rename note" : "New note"}</Dialog.Title>
		</Dialog.Header>
		<div class="grid gap-2 py-2">
			<Label.Root for="note-title">Name</Label.Root>
			<Input.Root id="note-title" bind:value={title} placeholder="Note name" />
		</div>
		<Dialog.Footer>
			<Dialog.Close>Cancel</Dialog.Close>
			<button
				type="button"
				class="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				onclick={submit}
			>
				{mode === "rename" ? "Rename" : "Create"}
			</button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
