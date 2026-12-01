<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type { AccentColor } from '#lib/types.ts';
	import Button from './Button.svelte';

	interface Props {
		title: string;
		/** Cor do jogo (do registro em #lib/games/index.ts), usada no fundo do título. */
		color: AccentColor;
		/** Pede confirmação antes de sair (ex.: partida em andamento). */
		confirmLeave?: boolean;
		/** Texto da confirmação de saída (o padrão fala do placar). */
		leaveMessage?: string;
		/** Conteúdo opcional à direita (ex.: <Chip> com a rodada). */
		children?: Snippet;
	}

	let {
		title,
		color,
		confirmLeave = false,
		leaveMessage = 'Vai sair mesmo? O placar dessa partida se perde.',
		children
	}: Props = $props();

	function handleBack(event: MouseEvent) {
		if (confirmLeave && !confirm(leaveMessage)) {
			event.preventDefault();
		}
	}
</script>

<header class="game-header">
	<Button href={resolve('/')} variant="white" square onclick={handleBack} aria-label="Voltar pro início">
		<span aria-hidden="true">←</span>
	</Button>
	<h1 class={['title', color]}>{title}</h1>
	<div class="extra">
		{@render children?.()}
	</div>
</header>

<style>
	.game-header {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		max-width: var(--content-width);
		min-height: var(--tap-size);
		margin-inline: auto;
	}

	.title {
		min-width: 0;
		padding: var(--space-1) var(--space-3);
		overflow: hidden;
		background: var(--title-bg);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		font-size: var(--text-lg);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pink {
		--title-bg: var(--pink);
	}

	.yellow {
		--title-bg: var(--yellow);
	}

	.blue {
		--title-bg: var(--blue);
	}

	.teal {
		--title-bg: var(--teal);
	}

	.orange {
		--title-bg: var(--orange);
	}

	.extra {
		flex-shrink: 0;
		margin-left: auto;
	}
</style>
