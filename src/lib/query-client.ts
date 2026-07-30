import { QueryClient } from '@tanstack/svelte-query';

export function makeQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: { staleTime: 60 * 1000 }
		}
	});
}
