<script lang="ts">
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import FinalScoreboard from '#lib/components/FinalScoreboard.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import PassDevice from '#lib/components/PassDevice.svelte';
	import PlayerSetup from '#lib/components/PlayerSetup.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { QuizGame } from '#lib/games/quiz/game.svelte.ts';
	import { roster } from '#lib/players.svelte.ts';
	import { pageTitle } from '#lib/site.ts';
	import { ms, screenIn, screenOut } from '#lib/utils/motion.ts';

	const info = getGame('quiz');
	const game = new QuizGame();
	const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

	// A lista global só existe no navegador: o setup aparece depois de carregá-la.
	onMount(() => roster.load());

	function start(names: string[]) {
		roster.save(names);
		game.start(names);
	}

	/** Muda quando a tela deve trocar com transição (pergunta → feedback fica na mesma tela). */
	const screen = $derived.by(() => {
		switch (game.phase) {
			case 'setup':
			case 'end':
				return game.phase;
			case 'pass':
				return `pass-${game.turnIndex}`;
			case 'question':
			case 'feedback':
				return `turn-${game.turnIndex}`;
		}
	});

	const inProgress = $derived(game.phase !== 'setup' && game.phase !== 'end');
	const answered = $derived(game.phase === 'feedback');
	const correctText = $derived(game.turn?.options.find((o) => o.correct)?.text ?? '');
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

<GameHeader title={info.name} color={info.color} confirmLeave={inProgress}>
	{#if inProgress}
		<Chip>Rodada {game.round}/{game.totalRounds}</Chip>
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
			{:else if game.phase === 'pass' && game.player}
				<PassDevice
					playerName={game.player.name}
					color={info.color}
					context={`Rodada ${game.round} de ${game.totalRounds}`}
					oncontinue={() => game.reveal()}
				/>
			{:else if (game.phase === 'question' || game.phase === 'feedback') && game.turn && game.player}
				<section class="turn">
					<Card>
						<div class="meta">
							<Chip color="blue">{game.turn.category}</Chip>
							<p class="who">Vez de <strong>{game.player.name}</strong></p>
						</div>
						<h2 class="question">{game.turn.question}</h2>
					</Card>

					<ul class="options">
						{#each game.turn.options as option, index (option.text)}
							{@const isSelected = game.selected === index}
							<li>
								<button
									type="button"
									class="option"
									class:correct={answered && option.correct}
									class:wrong={answered && isSelected && !option.correct}
									class:faded={answered && !option.correct && !isSelected}
									disabled={answered}
									onclick={() => game.answer(index)}
								>
									<span class="letter" aria-hidden="true">{LETTERS[index] ?? index + 1}</span>
									<span class="text">{option.text}</span>
									{#if answered && option.correct}
										<span class="mark" aria-label="Resposta certa">✓</span>
									{:else if answered && isSelected}
										<span class="mark" aria-label="Sua resposta">✗</span>
									{/if}
								</button>
							</li>
						{/each}
					</ul>

					{#if answered}
						<div class="feedback" role="status" in:fly={{ y: 16, duration: ms(200) }}>
							<Card color={game.answeredCorrectly ? 'teal' : 'orange'}>
								{#if game.answeredCorrectly}
									<p class="verdict">Mandou bem! +1 ponto</p>
								{:else}
									<p class="verdict">Errou! Acontece.</p>
									<p class="answer">A certa era <strong>{correctText}</strong>.</p>
								{/if}
								<Button block variant="white" onclick={() => game.next()}>
									{game.isLastTurn ? 'Ver quem ganhou' : 'Próxima'}
								</Button>
							</Card>
						</div>
					{/if}
				</section>
			{:else if game.phase === 'end'}
				<FinalScoreboard
					entries={game.players}
					maxScore={game.totalRounds}
					onplayagain={() => game.playAgain()}
					onchangeplayers={() => game.changePlayers()}
				/>
			{/if}
		</div>
	{/key}
</div>

<style>
	.screen {
		display: flex;
		flex-direction: column;
	}

	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.who {
		min-width: 0;
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	.question {
		font-size: var(--text-xl);
	}

	.options {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.option {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 500;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform 120ms ease-out,
			box-shadow 120ms ease-out,
			background-color 150ms ease-out;
	}

	@media (hover: hover) {
		.option:hover:not(:disabled) {
			box-shadow: var(--shadow-md);
		}
	}

	.option:active:not(:disabled) {
		box-shadow: none;
	}

	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.option:hover:not(:disabled) {
			transform: translate(-1px, -1px);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.option:active:not(:disabled) {
			transform: translate(2px, 2px);
		}

		.option.wrong {
			animation: shake 320ms ease-in-out;
		}
	}

	.option:disabled {
		cursor: default;
	}

	.letter {
		display: grid;
		flex-shrink: 0;
		place-items: center;
		width: 2rem;
		height: 2rem;
		background: var(--bg);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		font-weight: 700;
	}

	.text {
		flex: 1;
	}

	.mark {
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.option.correct {
		background: var(--teal);
		font-weight: 700;
	}

	.option.wrong {
		background: var(--orange);
		font-weight: 700;
	}

	.option.correct .letter,
	.option.wrong .letter {
		background: var(--white);
	}

	/* Alternativas que não importam mais: achatadas (sem sombra), sem perder contraste. */
	.option.faded {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
	}

	@keyframes shake {
		0%,
		100% {
			transform: translateX(0);
		}
		20%,
		60% {
			transform: translateX(-6px);
		}
		40%,
		80% {
			transform: translateX(6px);
		}
	}

	/* Fica grudado no rodapé para o botão "Próxima" estar sempre ao alcance. */
	.feedback {
		position: sticky;
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		text-align: center;
	}

	.verdict {
		font-size: var(--text-xl);
		font-weight: 700;
	}

	.answer {
		font-weight: 500;
	}
</style>
