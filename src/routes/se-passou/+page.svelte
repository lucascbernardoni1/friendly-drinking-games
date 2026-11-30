<script lang="ts">
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import PlayerSetup from '#lib/components/PlayerSetup.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { SePassouGame } from '#lib/games/se-passou/game.svelte.ts';
	import { STARTING_LIVES, formatAnswer, formatAsOf } from '#lib/games/se-passou/logic.ts';
	import type { SePassouPlayer } from '#lib/games/se-passou/types.ts';
	import { roster } from '#lib/players.svelte.ts';
	import { pageTitle } from '#lib/site.ts';
	import type { ScoreEntry } from '#lib/types.ts';
	import { ms, screenIn, screenOut } from '#lib/utils/motion.ts';

	const info = getGame('se-passou');
	const game = new SePassouGame();

	// A lista global só existe no navegador: o setup aparece depois de carregá-la.
	onMount(() => roster.load());

	function start(names: string[]) {
		roster.save(names);
		game.start(names);
	}

	/** Troca de tela a cada pergunta (inclusive ao pular); revelar e escolher ficam na mesma tela. */
	const screen = $derived(
		game.phase === 'setup' || game.phase === 'end'
			? game.phase
			: `round-${game.round}-${game.question?.question}`
	);

	const inProgress = $derived(game.phase !== 'setup' && game.phase !== 'end');
	const revealed = $derived(game.phase === 'revealed' || game.phase === 'result');

	function hearts(player: SePassouPlayer): string {
		return '♥'.repeat(player.lives) + '♡'.repeat(Math.max(0, STARTING_LIVES - player.lives));
	}

	function livesLabel(lives: number): string {
		return lives === 1 ? '1 vida' : `${lives} vidas`;
	}

	/** Quem saiu antes fica mais embaixo; o vivo recebe mais que qualquer rodada. */
	const finalEntries = $derived<ScoreEntry[]>(
		game.players.map((p) => ({ name: p.name, score: p.eliminatedRound ?? game.round + 1 }))
	);

	function scoreText(entry: ScoreEntry): string {
		const player = game.players.find((p) => p.name === entry.name);
		if (player?.eliminatedRound != null) return `saiu na rodada ${player.eliminatedRound}`;
		// Curto: a linha do vencedor tem fonte grande e o nome não pode ser cortado.
		return `♥ ${player?.lives ?? 0}`;
	}
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

<GameHeader title={info.name} color={info.color} confirmLeave={inProgress}>
	{#if inProgress}
		<Chip>Rodada {game.round}</Chip>
	{/if}
</GameHeader>

<div class="stage">
	{#key screen}
		<div class="screen" in:screenIn out:screenOut>
			{#if game.phase === 'setup'}
				{#if roster.loaded}
					<PlayerSetup
						minPlayers={info.minPlayers}
						maxPlayers={info.maxPlayers}
						initialNames={game.players.length > 0 ? game.playerNames : roster.names}
						startLabel="Bora"
						onstart={start}
					/>
				{/if}
			{:else if game.phase === 'end'}
				<FinalScoreboard
					entries={finalEntries}
					formatScore={scoreText}
					onplayagain={() => game.playAgain()}
					onchangeplayers={() => game.changePlayers()}
				/>
			{:else if game.question}
				{@const question = game.question}
				<section class="round">
					<Card>
						{#if question.asOf}
							<div class="meta">
								<Chip color="blue">atualizado em {formatAsOf(question.asOf)}</Chip>
							</div>
						{/if}
						<h2 class="question">{question.question}</h2>
					</Card>

					<Card color="blue">
						{#if revealed}
							<p class="answer-label">Resposta</p>
							<p class="answer-value" in:fly={{ y: 12, duration: ms(200) }}>
								{formatAnswer(question)}
							</p>
						{:else}
							<p class="answer-label">Resposta</p>
							<p class="answer-hidden" aria-hidden="true">● ● ● ●</p>
							<p class="visually-hidden">Escondida até alguém falar "se passou".</p>
							<Button block variant="white" onclick={() => game.reveal()}>Revelar resposta</Button>
						{/if}
					</Card>

					{#if game.phase === 'question'}
						<Button block variant="white" onclick={() => game.skip()}>Pular pergunta</Button>
					{/if}

					<section class="lives" aria-labelledby="lives-title">
						<h3 id="lives-title">{game.phase === 'revealed' ? 'Quem perde 1 vida?' : 'Vidas'}</h3>
						<ul class="lives-list">
							{#each game.players as player (player.name)}
								{@const isOut = player.lives === 0}
								<li>
									{#if game.phase === 'revealed' && !isOut}
										<button
											type="button"
											class="player pickable"
											class:selected={game.selected === player.name}
											aria-pressed={game.selected === player.name}
											onclick={() => game.select(player.name)}
										>
											<span class="player-name">{player.name}</span>
											<span class="hearts" role="img" aria-label={livesLabel(player.lives)}>
												{hearts(player)}
											</span>
										</button>
									{:else}
										<div class="player" class:out={isOut}>
											<span class="player-name">{player.name}</span>
											{#if isOut}
												<span class="status">fora</span>
											{:else}
												<span class="hearts" role="img" aria-label={livesLabel(player.lives)}>
													{hearts(player)}
												</span>
											{/if}
										</div>
									{/if}
								</li>
							{/each}
						</ul>
					</section>

					{#if game.phase === 'revealed' && game.selected}
						<div class="footer" in:fly={{ y: 16, duration: ms(200) }}>
							<Button block onclick={() => game.confirmLoss()}>
								Tirar 1 vida de {game.selected}
							</Button>
						</div>
					{:else if game.phase === 'result' && game.lastLoser}
						{@const loser = game.lastLoser}
						<div class="footer" role="status" in:fly={{ y: 16, duration: ms(200) }}>
							<Card color={loser.lives === 0 ? 'orange' : 'yellow'}>
								{#if loser.lives === 0}
									<p class="verdict">{loser.name} tá fora!</p>
								{:else}
									<p class="verdict">
										{loser.name} perdeu 1 vida. {loser.lives === 1 ? 'Resta 1.' : `Restam ${loser.lives}.`}
									</p>
								{/if}
								<Button block variant="white" onclick={() => game.next()}>
									{game.isOver ? 'Ver quem ganhou' : 'Próxima pergunta'}
								</Button>
							</Card>
						</div>
					{/if}
				</section>
			{/if}
		</div>
	{/key}
</div>

<style>
	.screen {
		display: flex;
		flex-direction: column;
	}

	.round {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.meta {
		display: flex;
	}

	.question {
		font-size: var(--text-xl);
	}

	.answer-label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.answer-value,
	.answer-hidden {
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}

	.answer-hidden {
		letter-spacing: 0.1em;
	}

	.lives {
		display: grid;
		gap: var(--space-3);
	}

	h3 {
		font-size: var(--text-lg);
	}

	.lives-list {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Linha [nome | corações]: estática antes de revelar, botão depois. */
	.player {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-2) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
		text-align: left;
	}

	.player-name {
		min-width: 0;
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hearts {
		flex-shrink: 0;
		font-size: var(--text-lg);
		letter-spacing: 0.1em;
	}

	.player.out {
		background: var(--bg);
		color: var(--ink-soft);
	}

	.status {
		font-size: var(--text-sm);
		font-weight: 700;
	}

	/* Mesmo padrão do Button / alternativas do Quiz. */
	.pickable {
		box-shadow: var(--shadow-sm);
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform 120ms ease-out,
			box-shadow 120ms ease-out,
			background-color 150ms ease-out;
	}

	.pickable.selected {
		background: var(--yellow);
	}

	.pickable.selected .player-name {
		font-weight: 700;
	}

	@media (hover: hover) {
		.pickable:hover {
			box-shadow: var(--shadow-md);
		}
	}

	.pickable:active {
		box-shadow: none;
	}

	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.pickable:hover {
			transform: translate(-1px, -1px);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.pickable:active {
			transform: translate(2px, 2px);
		}
	}

	/* Fica grudado no rodapé para a ação estar sempre ao alcance. */
	.footer {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		text-align: center;
	}

	.verdict {
		font-size: var(--text-xl);
		font-weight: 700;
	}
</style>
