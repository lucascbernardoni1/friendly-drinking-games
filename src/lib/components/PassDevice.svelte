<script lang="ts">
	import type { AccentColor } from '#lib/types.ts';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import Chip from './Chip.svelte';

	interface Props {
		playerName: string;
		/** Cor cheia do card; normalmente a cor do jogo. */
		color?: AccentColor;
		/** Etiqueta acima do nome (ex.: "Rodada 2 de 5"). */
		context?: string;
		oncontinue: () => void;
	}

	let { playerName, color = 'blue', context, oncontinue }: Props = $props();
</script>

<section class="pass">
	<Card {color} padding="xl">
		<div class="body">
			{#if context}
				<Chip>{context}</Chip>
			{/if}
			<p class="lead">Passa o celular pro(a)</p>
			<h2 class="name">{playerName}</h2>
			<p class="hint">Só toca no botão quando estiver com o celular na mão. Nada de espiar.</p>
		</div>
		<Button block variant="white" onclick={oncontinue}>Bora</Button>
	</Card>
</section>

<style>
	.pass {
		display: grid;
		flex: 1;
		padding-bottom: var(--space-2);
	}

	/* Centraliza o conteúdo no espaço livre do card; o botão fica embaixo. */
	.body {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		margin-block: auto;
		padding-block: var(--space-6);
		text-align: center;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.name {
		max-width: 100%;
		font-size: var(--text-display);
		line-height: 1;
		overflow-wrap: anywhere;
	}

	.hint {
		max-width: 22rem;
		font-size: var(--text-sm);
	}
</style>
