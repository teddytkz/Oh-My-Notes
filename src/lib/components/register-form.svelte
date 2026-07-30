<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		FieldGroup,
		Field,
		FieldLabel,
		FieldDescription
	} from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLFormAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: WithElementRef<HTMLFormAttributes> = $props();

	const id = $props.id();

	let email = $state('');
	let password = $state('');
	let error = $state('');
	let loading = $state(false);

	async function onSubmit(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		loading = true;
		try {
			const res = await fetch('/api/auth/register', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, password })
			});
			if (!res.ok) {
				const data = await res.json().catch(() => ({}));
				error = (data as { message?: string }).message ?? 'Registration failed';
				return;
			}
			await goto('/dashboard');
		} catch {
			error = 'Network error';
		} finally {
			loading = false;
		}
	}
</script>

<form class={cn('flex flex-col gap-6', className)} bind:this={ref} onsubmit={onSubmit} {...restProps}>
	<FieldGroup>
		<div class="flex flex-col items-center gap-1 text-center">
			<h1 class="text-2xl font-bold">Create an account</h1>
			<p class="text-muted-foreground text-sm text-balance">
				Enter your email below to create your account
			</p>
		</div>
		<Field>
			<FieldLabel for="email-{id}">Email</FieldLabel>
			<Input id="email-{id}" type="email" placeholder="m@example.com" bind:value={email} required />
		</Field>
		<Field>
			<FieldLabel for="password-{id}">Password</FieldLabel>
			<Input id="password-{id}" type="password" bind:value={password} required />
		</Field>
		{#if error}
			<p class="text-destructive text-sm">{error}</p>
		{/if}
		<Field>
			<Button type="submit" disabled={loading}>{loading ? 'Creating…' : 'Register'}</Button>
		</Field>
		<FieldDescription class="text-center">
			Already have an account?
			<a href="/login" class="underline underline-offset-4">Sign in</a>
		</FieldDescription>
	</FieldGroup>
</form>
