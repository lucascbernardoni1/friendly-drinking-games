<script lang="ts">
	// Space Grotesk self-hosted (@fontsource): 400 e 500 no corpo, 700 nos títulos.
	import '@fontsource/space-grotesk/400.css';
	import '@fontsource/space-grotesk/500.css';
	import '@fontsource/space-grotesk/700.css';
	import '../app.css';
	import { page } from '$app/state';
	import { fade } from 'svelte/transition';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import { ms } from '#lib/utils/motion.ts';
	import { SITE_DESCRIPTION } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<meta name="description" content={SITE_DESCRIPTION} />
</svelte:head>

<main class="app">
	<!-- Fade curto ao trocar de rota (não roda no carregamento inicial). -->
	{#key page.url.pathname}
		<div class="route" in:fade={{ duration: ms(180) }}>
			{@render children()}
		</div>
	{/key}
</main>

<ConfirmDialog />

<style>
	.app {
		display: flex;
		flex-direction: column;
		width: 100%;
		max-width: var(--page-width);
		min-height: 100dvh;
		margin: 0 auto;
		padding: max(var(--space-4), env(safe-area-inset-top)) max(var(--space-4), env(safe-area-inset-right))
			max(var(--space-5), env(safe-area-inset-bottom)) max(var(--space-4), env(safe-area-inset-left));
	}

	.route {
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: var(--space-5);
	}
</style>
