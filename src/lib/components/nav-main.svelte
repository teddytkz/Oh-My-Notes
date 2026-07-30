<script lang="ts">
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import UsersIcon from "@lucide/svelte/icons/users";
</script>

<Sidebar.Group>
	<Sidebar.GroupLabel>Administrator</Sidebar.GroupLabel>
	<Sidebar.Menu>
		<Sidebar.MenuItem>
			<Sidebar.MenuButton tooltipContent="User">
				{#snippet child({ props })}
					<a href="/dashboard/admin/users" {...props}>
						<UsersIcon />
						<span>User</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>
	</Sidebar.Menu>
</Sidebar.Group>
