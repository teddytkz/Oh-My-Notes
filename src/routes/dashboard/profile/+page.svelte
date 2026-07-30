<script lang="ts">
	import LaptopIcon from "@lucide/svelte/icons/laptop";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as Breadcrumb from "$lib/components/ui/breadcrumb/index.js";
	import * as Dialog from "$lib/components/ui/dialog/index.js";
	import { Separator } from "$lib/components/ui/separator/index.js";
	import { Button } from "$lib/components/ui/button/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Field, FieldGroup, FieldLabel } from "$lib/components/ui/field/index.js";
	import { invalidateAll } from "$app/navigation";
	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();

	let username = $state(data.profile.username);
	let name = $state(data.profile.name);
	let saving = $state(false);
	let error = $state("");
	let success = $state("");

	$effect(() => {
		username = data.profile.username;
		name = data.profile.name;
	});

	async function saveProfile(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		error = "";
		success = "";
		try {
			const res = await fetch("/api/auth/me", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ username, name }),
			});
			if (!res.ok) {
				const body = await res.json().catch(() => ({}));
				error = (body as { message?: string }).message ?? "Failed to update profile";
				return;
			}
			success = "Profile updated";
			await invalidateAll();
		} catch {
			error = "Network error";
		} finally {
			saving = false;
		}
	}

	let revoking = $state<number | null>(null);

	async function revokeSession(id: number) {
		if (revoking !== null) return;
		revoking = id;
		try {
			await fetch(`/api/auth/sessions/${id}`, { method: "DELETE" });
			await invalidateAll();
		} finally {
			revoking = null;
		}
	}

	function describeUserAgent(ua: string | null): string {
		if (!ua) return "Unknown device";
		const browser = /Edg\//.test(ua)
			? "Edge"
			: /Chrome\//.test(ua)
				? "Chrome"
				: /Firefox\//.test(ua)
					? "Firefox"
					: /Safari\//.test(ua)
						? "Safari"
						: "Browser";
		const os = /Windows/.test(ua)
			? "Windows"
			: /Mac OS X/.test(ua)
				? "macOS"
				: /Android/.test(ua)
					? "Android"
					: /iPhone|iPad/.test(ua)
						? "iOS"
						: /Linux/.test(ua)
							? "Linux"
							: "";
		return [browser, os].filter(Boolean).join(" on ");
	}

	function formatDateTime(d: Date | string): string {
		const date = d instanceof Date ? d : new Date(d);
		return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
	}

	let passwordDialogOpen = $state(false);
	let oldPassword = $state("");
	let newPassword = $state("");
	let changingPassword = $state(false);
	let passwordError = $state("");

	function passwordScore(pw: string): number {
		if (!pw) return 0;
		let score = 0;
		if (pw.length >= 8) score++;
		if (pw.length >= 12) score++;
		if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
		if (/\d/.test(pw)) score++;
		if (/[^a-zA-Z0-9]/.test(pw)) score++;
		return Math.min(score, 4);
	}

	const passwordMeter = [
		{ label: "Weak", color: "bg-destructive" },
		{ label: "Weak", color: "bg-destructive" },
		{ label: "Fair", color: "bg-orange-500" },
		{ label: "Good", color: "bg-yellow-500" },
		{ label: "Strong", color: "bg-emerald-500" },
	];

	function openPasswordDialog() {
		oldPassword = "";
		newPassword = "";
		passwordError = "";
		passwordDialogOpen = true;
	}

	async function changePassword() {
		passwordError = "";
		if (!oldPassword || !newPassword) {
			passwordError = "Fill in both fields";
			return;
		}
		if (newPassword.length < 8) {
			passwordError = "New password must be at least 8 characters";
			return;
		}
		changingPassword = true;
		try {
			const res = await fetch("/api/auth/password", {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ oldPassword, newPassword }),
			});
			if (!res.ok) {
				const body = await res.json().catch(() => ({}));
				passwordError = (body as { message?: string }).message ?? "Failed to change password";
				return;
			}
			passwordDialogOpen = false;
		} catch {
			passwordError = "Network error";
		} finally {
			changingPassword = false;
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
					<Breadcrumb.Page>Profile</Breadcrumb.Page>
				</Breadcrumb.Item>
			</Breadcrumb.List>
		</Breadcrumb.Root>
	</header>

	<div class="flex-1 overflow-y-auto p-4 md:p-6">
		<div class="flex max-w-2xl flex-col gap-10">
			<section class="flex flex-col gap-4">
				<div>
					<h2 class="text-lg font-medium">Profile</h2>
					<p class="text-sm text-muted-foreground">Update your username and display name.</p>
				</div>
				<form class="flex flex-col gap-4" onsubmit={saveProfile}>
					<FieldGroup>
						<Field>
							<FieldLabel for="profile-email">Email</FieldLabel>
							<Input id="profile-email" value={data.profile.email} disabled />
						</Field>
						<Field>
							<FieldLabel for="profile-username">Username</FieldLabel>
							<Input id="profile-username" bind:value={username} required minlength={3} maxlength={32} />
						</Field>
						<Field>
							<FieldLabel for="profile-name">Name</FieldLabel>
							<Input id="profile-name" bind:value={name} placeholder="Your name" maxlength={255} />
						</Field>
						{#if error}
							<p class="text-sm text-destructive">{error}</p>
						{/if}
						{#if success}
							<p class="text-sm text-muted-foreground">{success}</p>
						{/if}
						<div>
							<Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
						</div>
					</FieldGroup>
				</form>
			</section>

			<section class="flex flex-col gap-4">
				<div>
					<h2 class="text-lg font-medium">Password</h2>
					<p class="text-sm text-muted-foreground">Change the password used to sign in.</p>
				</div>
				<div>
					<Button variant="outline" onclick={openPasswordDialog}>Change password</Button>
				</div>
			</section>

			<section class="flex flex-col gap-4">
				<div>
					<h2 class="text-lg font-medium">Sessions</h2>
					<p class="text-sm text-muted-foreground">Devices currently signed in to your account.</p>
				</div>
				<ul class="flex flex-col gap-2">
					{#each data.sessions as session (session.id)}
						<li class="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
							<div class="flex min-w-0 items-center gap-3">
								<LaptopIcon class="size-4 shrink-0 text-muted-foreground" />
								<div class="min-w-0">
									<p class="truncate text-sm font-medium">
										{describeUserAgent(session.userAgent)}
										{#if session.current}
											<span class="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
												>This device</span
											>
										{/if}
									</p>
									<p class="text-xs text-muted-foreground">Signed in {formatDateTime(session.createdAt)}</p>
								</div>
							</div>
							{#if !session.current}
								<Button
									variant="outline"
									size="sm"
									disabled={revoking === session.id}
									onclick={() => revokeSession(session.id)}
								>
									{revoking === session.id ? "Revoking…" : "Revoke"}
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		</div>
	</div>
</div>

<Dialog.Root bind:open={passwordDialogOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Change password</Dialog.Title>
		</Dialog.Header>
		<FieldGroup>
			<Field>
				<FieldLabel for="old-password">Current password</FieldLabel>
				<Input
					id="old-password"
					type="password"
					bind:value={oldPassword}
					autocomplete="current-password"
					required
				/>
			</Field>
			<Field>
				<FieldLabel for="new-password">New password</FieldLabel>
				<Input
					id="new-password"
					type="password"
					bind:value={newPassword}
					autocomplete="new-password"
					minlength={8}
					required
				/>
				<div class="flex gap-1">
					{#each [0, 1, 2, 3] as i (i)}
						<div
							class="h-1.5 flex-1 rounded-full {passwordScore(newPassword) > i
								? passwordMeter[passwordScore(newPassword)].color
								: 'bg-muted'}"
						></div>
					{/each}
				</div>
				{#if newPassword}
					<p class="text-xs text-muted-foreground">{passwordMeter[passwordScore(newPassword)].label}</p>
				{/if}
			</Field>
			{#if passwordError}
				<p class="text-sm text-destructive">{passwordError}</p>
			{/if}
		</FieldGroup>
		<Dialog.Footer>
			<Dialog.Close>Cancel</Dialog.Close>
			<Button disabled={changingPassword} onclick={changePassword}>
				{changingPassword ? "Saving…" : "Change password"}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
