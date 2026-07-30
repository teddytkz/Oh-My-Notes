<script lang="ts">
	import LaptopIcon from "@lucide/svelte/icons/laptop";
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
	import * as Breadcrumb from "$lib/components/ui/breadcrumb/index.js";
	import { Separator } from "$lib/components/ui/separator/index.js";
	import { Input } from "$lib/components/ui/input/index.js";
	import { Field, FieldGroup, FieldLabel } from "$lib/components/ui/field/index.js";
	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();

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
</script>

<div class="flex flex-1 min-h-0 flex-col overflow-hidden">
	<header class="flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
		<Sidebar.Trigger class="-ml-1" />
		<Separator orientation="vertical" class="mr-2 data-[orientation=vertical]:h-4" />
		<Breadcrumb.Root>
			<Breadcrumb.List>
				<Breadcrumb.Item>
					<Breadcrumb.Link href="/dashboard/admin/users">Users</Breadcrumb.Link>
				</Breadcrumb.Item>
				<Breadcrumb.Separator />
				<Breadcrumb.Item>
					<Breadcrumb.Page>{data.profile.name || data.profile.username}</Breadcrumb.Page>
				</Breadcrumb.Item>
			</Breadcrumb.List>
		</Breadcrumb.Root>
	</header>

	<div class="flex-1 overflow-y-auto p-4 md:p-6">
		<div class="flex max-w-2xl flex-col gap-10">
			<section class="flex flex-col gap-4">
				<div>
					<h2 class="text-lg font-medium">Profile</h2>
					<p class="text-sm text-muted-foreground">Read-only account details.</p>
				</div>
				<FieldGroup>
					<Field>
						<FieldLabel for="profile-email">Email</FieldLabel>
						<Input id="profile-email" value={data.profile.email} disabled />
					</Field>
					<Field>
						<FieldLabel for="profile-username">Username</FieldLabel>
						<Input id="profile-username" value={data.profile.username} disabled />
					</Field>
					<Field>
						<FieldLabel for="profile-name">Name</FieldLabel>
						<Input id="profile-name" value={data.profile.name} disabled />
					</Field>
					<Field>
						<FieldLabel for="profile-role">Role</FieldLabel>
						<Input id="profile-role" value={data.profile.role} disabled />
					</Field>
				</FieldGroup>
			</section>

			<section class="flex flex-col gap-4">
				<div>
					<h2 class="text-lg font-medium">Sessions</h2>
					<p class="text-sm text-muted-foreground">Devices currently signed in to this account.</p>
				</div>
				<ul class="flex flex-col gap-2">
					{#each data.sessions as session (session.id)}
						<li class="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
							<div class="flex min-w-0 items-center gap-3">
								<LaptopIcon class="size-4 shrink-0 text-muted-foreground" />
								<div class="min-w-0">
									<p class="truncate text-sm font-medium">{describeUserAgent(session.userAgent)}</p>
									<p class="text-xs text-muted-foreground">Signed in {formatDateTime(session.createdAt)}</p>
								</div>
							</div>
						</li>
					{:else}
						<li class="text-sm text-muted-foreground">No active sessions.</li>
					{/each}
				</ul>
			</section>
		</div>
	</div>
</div>
