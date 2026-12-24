<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type { AccentColor } from '#lib/types.ts';
	import { askConfirm } from '#lib/utils/confirm.svelte.ts';
	import Button from './Button.svelte';

	interface Props {
		title: string;
		/** Cor do jogo (do registro em #lib/games/index.ts), usada no fundo do título. */
		color: AccentColor;
		/** Pede confirmação antes de sair (ex.: partida em andamento). */
		confirmLeave?: boolean;
		/** Pergunta da confirmação de saída. */
		leaveTitle?: string;
		/** O que a pessoa perde ao sair (o padrão fala do placar). */
		leaveText?: string;
		/** Outra opção na confirmação, em vez de sair (ex.: trocar de jogo). */
		leaveAlternative?: { label: string; run: () => void };
		/** Chamado quando a saída acontece (confirmada, ou sem precisar confirmar). Cancelar não chama. */
		onleave?: () => void;
		/** Conteúdo opcional à direita (ex.: <Chip> com a rodada). */
		children?: Snippet;
	}

	let {
		title,
		color,
		confirmLeave = false,
		leaveTitle = 'Vai sair mesmo?',
		leaveText = 'O placar dessa partida se perde.',
		leaveAlternative,
		onleave,
		children
	}: Props = $props();

	async function handleBack(event: MouseEvent) {
		if (!confirmLeave) {
			onleave?.();
			return;
		}
		// O link não espera a resposta: segura o clique e navega depois do sim.
		event.preventDefault();
		const ok = await askConfirm({
			title: leaveTitle,
			text: leaveText,
			accept: 'Sair',
			cancel: 'Ficar',
			alternative: leaveAlternative,
			// Mudou o que está escrito (ex.: a partida acabou): a pergunta já é outra.
			key: () => [confirmLeave, leaveTitle, leaveText, leaveAlternative?.label].join('|')
		});
		if (!ok) return;
		onleave?.();
		await goto(resolve('/'));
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
