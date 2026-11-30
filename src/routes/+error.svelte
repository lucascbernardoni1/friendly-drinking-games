<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import { pageTitle } from '#lib/site.ts';

	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{pageTitle(notFound ? 'Página não encontrada' : 'Erro')}</title>
</svelte:head>

<section class="error">
	<Card padding="xl">
		<div class="body">
			<div class="icon" aria-hidden="true">🤷</div>
			<h1>{notFound ? 'Essa página não existe.' : 'Deu ruim.'}</h1>
			<p>{notFound ? 'Ou o link tá errado, ou esse jogo ainda não saiu.' : page.error?.message}</p>
		</div>
		<Button href={resolve('/')} variant="yellow" block>Voltar pro início</Button>
	</Card>
</section>

<style>
	.error {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: center;
		width: 100%;
		max-width: var(--content-width);
		margin-inline: auto;
	}

	.body {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
		text-align: center;
	}

	.icon {
		font-size: 4rem;
		line-height: 1;
	}

	h1 {
		font-size: var(--text-2xl);
	}

	p {
		font-weight: 500;
	}
</style>
