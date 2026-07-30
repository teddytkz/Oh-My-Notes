<script lang="ts" module>
	import ChartPieIcon from "@lucide/svelte/icons/chart-pie";
	import FrameIcon from "@lucide/svelte/icons/frame";
	import LifeBuoyIcon from "@lucide/svelte/icons/life-buoy";
	import MapIcon from "@lucide/svelte/icons/map";
	import SendIcon from "@lucide/svelte/icons/send";

	const data = {
		user: {
			name: "shadcn",
			email: "m@example.com",
			avatar: "/avatars/shadcn.jpg",
		},
		navSecondary: [
			{
				title: "Support",
				url: "#",
				icon: LifeBuoyIcon,
			},
			{
				title: "Feedback",
				url: "#",
				icon: SendIcon,
			},
		],
		projects: [
			{
				name: "Design Engineering",
				url: "#",
				icon: FrameIcon,
			},
			{
				name: "Sales & Marketing",
				url: "#",
				icon: ChartPieIcon,
			},
			{
				name: "Travel",
				url: "#",
				icon: MapIcon,
			},
		],
	};
</script>

<script lang="ts">
	import NavMain from "./nav-main.svelte";
	import NavNotes from "./nav-notes.svelte";
	import NavSecondary from "./nav-secondary.svelte";
	import NavUser from "./nav-user.svelte";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import { notesStore } from "$lib/notes.svelte.js";
	import CommandIcon from "@lucide/svelte/icons/command";
	import type { ComponentProps } from "svelte";

	let {
		ref = $bindable(null),
		user,
		adminUsers = [],
		...restProps
	}: ComponentProps<typeof Sidebar.Root> & {
		user?: { id: number; username: string; name: string; email: string; role: "administrator" | "user" };
		adminUsers?: { id: number; username: string; name: string; email: string; role: "administrator" | "user" }[];
	} = $props();

	// ponytail: demo `data.user` is the fallback; real user passed from dashboard layout
	const navUser = $derived(
		user ? { name: user.name || user.username, email: user.email, avatar: "" } : data.user
	);
</script>

<Sidebar.Root bind:ref variant="inset" {...restProps}>
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton size="lg">
					{#snippet child({ props })}
						<a href="##" {...props}>
							<div
								class="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg"
							>
								<CommandIcon class="size-4" />
							</div>
							<div class="grid flex-1 text-start text-sm leading-tight">
								<span class="truncate font-medium">Acme Inc</span>
								<span class="truncate text-xs">Enterprise</span>
							</div>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
			{#if user?.role === "administrator"}
				<Sidebar.MenuItem>
					<select
						class="w-full rounded-md border border-sidebar-border bg-sidebar px-2 py-1.5 text-sm text-sidebar-foreground"
						value={notesStore.viewUserId === null ? user.id : notesStore.viewUserId}
						onchange={(e) => {
							const v = e.currentTarget.value;
							notesStore.setViewUser(v === "all" ? "all" : Number(v));
						}}
					>
						{#each adminUsers as adminUser (adminUser.id)}
							<option value={adminUser.id}>
								{adminUser.name || adminUser.username}{adminUser.id === user.id ? " (you)" : ""}
							</option>
						{/each}
						<option value="all">All</option>
					</select>
				</Sidebar.MenuItem>
			{/if}
		</Sidebar.Menu>
	</Sidebar.Header>
	<Sidebar.Content>
		<NavNotes />
		{#if user?.role === "administrator"}
			<NavMain />
		{/if}
		<NavSecondary items={data.navSecondary} class="mt-auto" />
	</Sidebar.Content>
	<Sidebar.Footer>
		<NavUser user={navUser} />
	</Sidebar.Footer>
</Sidebar.Root>
