<script lang="ts">
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as Breadcrumb from "$lib/components/ui/breadcrumb/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import * as Table from "$lib/components/ui/table/index.js";
	import { Separator } from "$lib/components/ui/separator/index.js";
	import { Button } from "$lib/components/ui/button/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Field, FieldGroup, FieldLabel } from "$lib/components/ui/field/index.js";
	import { createQuery, useQueryClient } from "@tanstack/svelte-query";
	import { page } from "$app/state";

	type AdminUser = {
		id: number;
		username: string;
		name: string;
		email: string;
		role: "administrator" | "user";
		createdAt: string;
	};

	const queryClient = useQueryClient();

	const usersQuery = createQuery<AdminUser[]>(() => ({
		queryKey: ["admin-users"],
		queryFn: async () => {
			const res = await fetch("/api/admin/users");
			if (!res.ok) throw new Error("Failed to load users");
			const body = await res.json();
			return body.users;
		},
	}));

	let addDialogOpen = $state(false);
	let email = $state("");
	let username = $state("");
	let name = $state("");
	let password = $state("");
	let role = $state<"administrator" | "user">("user");
	let creating = $state(false);
	let createError = $state("");

	function openAddDialog() {
		email = "";
		username = "";
		name = "";
		password = "";
		role = "user";
		createError = "";
		addDialogOpen = true;
	}

	async function createUser() {
		creating = true;
		createError = "";
		try {
			const res = await fetch("/api/admin/users", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					email,
					password,
					username: username.trim() || undefined,
					name: name.trim() || undefined,
					role,
				}),
			});
			if (!res.ok) {
				const body = await res.json().catch(() => ({}));
				createError = (body as { message?: string }).message ?? "Failed to create user";
				return;
			}
			addDialogOpen = false;
			await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
		} catch {
			createError = "Network error";
		} finally {
			creating = false;
		}
	}

	let deleting = $state<number | null>(null);

	async function deleteUser(id: number) {
		if (deleting !== null) return;
		deleting = id;
		try {
			await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
			await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
		} finally {
			deleting = null;
		}
	}
</script>

<div class="flex flex-1 min-h-0 flex-col overflow-hidden">
	<header class="flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
		<Sidebar.Trigger class="-ml-1" />
		<Separator orientation="vertical" class="mr-2 data-[orientation=vertical]:h-4" />
		<Breadcrumb.Root>
			<Breadcrumb.List>
				<Breadcrumb.Item>
					<Breadcrumb.Page>Users</Breadcrumb.Page>
				</Breadcrumb.Item>
			</Breadcrumb.List>
		</Breadcrumb.Root>
	</header>

	<div class="flex-1 overflow-y-auto p-4 md:p-6">
		<div class="flex flex-col gap-4">
			<div class="flex items-center justify-between">
				<div>
					<h2 class="text-lg font-medium">Users</h2>
					<p class="text-sm text-muted-foreground">Manage administrator and user accounts.</p>
				</div>
				<Button onclick={openAddDialog}>Add user</Button>
			</div>

			{#if usersQuery.isPending}
				<p class="text-sm text-muted-foreground">Loading…</p>
			{:else if usersQuery.isError}
				<p class="text-sm text-destructive">{usersQuery.error?.message ?? "Failed to load users"}</p>
			{:else if !usersQuery.data.length}
				<p class="text-sm text-muted-foreground">No users found.</p>
			{:else}
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>Name</Table.Head>
							<Table.Head>Username</Table.Head>
							<Table.Head>Email</Table.Head>
							<Table.Head>Role</Table.Head>
							<Table.Head class="text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each usersQuery.data as u (u.id)}
							<Table.Row>
								<Table.Cell class="font-medium">{u.name || u.username}</Table.Cell>
								<Table.Cell>{u.username}</Table.Cell>
								<Table.Cell class="text-muted-foreground">{u.email}</Table.Cell>
								<Table.Cell>
									<span class="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
										{u.role}
									</span>
								</Table.Cell>
								<Table.Cell class="text-right">
									<div class="flex justify-end gap-2">
										<Button variant="outline" size="sm" href={`/dashboard/admin/users/${u.id}`}>
											Profile
										</Button>
										{#if u.id !== page.data.user?.id}
											<Button
												variant="destructive"
												size="sm"
												disabled={deleting === u.id}
												onclick={() => deleteUser(u.id)}
											>
												{deleting === u.id ? "Deleting…" : "Delete"}
											</Button>
										{/if}
									</div>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			{/if}
		</div>
	</div>
</div>

<Dialog.Root bind:open={addDialogOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Add user</Dialog.Title>
		</Dialog.Header>
		<FieldGroup>
			<Field>
				<FieldLabel for="new-user-email">Email</FieldLabel>
				<Input id="new-user-email" type="email" bind:value={email} required />
			</Field>
			<Field>
				<FieldLabel for="new-user-username">Username (optional)</FieldLabel>
				<Input id="new-user-username" bind:value={username} minlength={3} maxlength={32} />
			</Field>
			<Field>
				<FieldLabel for="new-user-name">Name (optional)</FieldLabel>
				<Input id="new-user-name" bind:value={name} maxlength={255} />
			</Field>
			<Field>
				<FieldLabel for="new-user-password">Password</FieldLabel>
				<Input
					id="new-user-password"
					type="password"
					bind:value={password}
					minlength={8}
					required
					autocomplete="new-password"
				/>
			</Field>
			<Field>
				<FieldLabel for="new-user-role">Role</FieldLabel>
				<select
					id="new-user-role"
					bind:value={role}
					class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
				>
					<option value="user">User</option>
					<option value="administrator">Administrator</option>
				</select>
			</Field>
			{#if createError}
				<p class="text-sm text-destructive">{createError}</p>
			{/if}
		</FieldGroup>
		<Dialog.Footer>
			<Dialog.Close>Cancel</Dialog.Close>
			<Button
				disabled={creating || !email || password.length < 8}
				onclick={createUser}
			>
				{creating ? "Creating…" : "Create"}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
