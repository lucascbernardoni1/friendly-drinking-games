<script lang="ts">
	import type { ScoreEntry } from '#lib/types.ts';
	import { rankEntries } from '#lib/utils/ranking.ts';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import Chip from './Chip.svelte';

	interface Props {
		entries: readonly ScoreEntry[];
		/** Pontuação máxima possível, para exibir "3/5". Omitido: mostra só os pontos. */
		maxScore?: number;
		/** Texto da coluna de pontos, quando "pontos" não faz sentido no jogo (ex.: "saiu na rodada 5"). */
		formatScore?: (entry: ScoreEntry) => string;
		onplayagain: () => void;
		/** Se informado, mostra o botão para voltar ao setup de jogadores. */
		onchangeplayers?: () => void;
	}

	let { entries, maxScore, formatScore, onplayagain, onchangeplayers }: Props = $props();

	const ranked = $derived(rankEntries(entries));
	const winners = $derived(ranked.filter((entry) => entry.rank === 1));
	/** Posição do último lugar; só "paga a pizza" se não estiver empatado com o primeiro. */
	const lastRank = $derived(Math.max(0, ...ranked.map((entry) => entry.rank)));

	const headline = $derived.by(() => {
		if (winners.length === 0) return 'Fim de jogo';
		if (winners.length === entries.length) return 'Empate geral. Ninguém paga a pizza.';
		if (winners.length === 1) return `${winners[0]?.name} levou essa!`;
		return `Empate entre ${formatList(winners.map((w) => w.name))}!`;
	});

	const medals: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

	function formatList(items: string[]): string {
		if (items.length <= 1) return items.join('');
		return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
	}

	function scoreText(entry: ScoreEntry): string {
		if (formatScore) return formatScore(entry);
		const { score } = entry;
		if (maxScore !== undefined) return `${score}/${maxScore}`;
		return `${score} ${score === 1 ? 'ponto' : 'pontos'}`;
	}
</script>

<section class="scoreboard">
	<header class="intro">
		<div class="trophy" aria-hidden="true">🏆</div>
		<h2>{headline}</h2>
	</header>

	<ol class="ranking">
		{#each ranked as entry (entry.name)}
			{@const isWinner = entry.rank === 1}
			<Card as="li" color={isWinner ? 'yellow' : 'white'} padding={isWinner ? 'lg' : 'md'}>
				<div class={['row', { winner: isWinner }]}>
					<span class="rank">
						<span aria-hidden="true">{medals[entry.rank] ?? `${entry.rank}º`}</span>
						<span class="visually-hidden">{entry.rank}º lugar:</span>
					</span>
					<span class="name">{entry.name}</span>
					<span class="score">{scoreText(entry)}</span>
				</div>
				{#if lastRank > 1 && entry.rank === lastRank}
					<Chip color="orange">paga a pizza 🍕</Chip>
				{/if}
			</Card>
		{/each}
	</ol>

	<div class="actions">
		<Button block onclick={onplayagain}>Jogar de novo</Button>
		{#if onchangeplayers}
			<Button block variant="white" onclick={onchangeplayers}>Trocar jogadores</Button>
		{/if}
	</div>
</section>

<style>
	.scoreboard {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		padding-bottom: var(--space-2);
	}

	.intro {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		text-align: center;
	}

	.trophy {
		font-size: 3.5rem;
		line-height: 1;
	}

	h2 {
		font-size: var(--text-2xl);
		overflow-wrap: anywhere;
	}

	.ranking {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 2.5rem;
	}

	.rank {
		min-width: 2rem;
		font-size: var(--text-lg);
		font-weight: 700;
		text-align: center;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.score {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.winner .rank {
		font-size: var(--text-2xl);
	}

	.winner .name,
	.winner .score {
		font-size: var(--text-xl);
		font-weight: 700;
	}

	.actions {
		display: grid;
		gap: var(--space-3);
	}
</style>
