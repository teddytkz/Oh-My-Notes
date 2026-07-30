<script lang="ts">
	import AppSidebar from "$lib/components/app-sidebar.svelte";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import type { LayoutData } from "./$types";

	let { data, children }: { data: LayoutData; children: import("svelte").Snippet } = $props();
</script>

<Sidebar.Provider class="h-dvh">
	<AppSidebar user={data.user} adminUsers={data.adminUsers} />
	<Sidebar.Inset class="overflow-hidden">
		{@render children()}
	</Sidebar.Inset>
</Sidebar.Provider>
