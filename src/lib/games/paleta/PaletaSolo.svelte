<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import { getGame } from '#lib/games/index.ts';
	import { screenIn, screenOut, settleTaps } from '#lib/utils/motion.ts';
	import { keepScreenOn } from '#lib/utils/wakeLock.ts';
	import { rgb8ToCss, scoreReaction, scoreTier } from './color.ts';
	import Countdown from './Countdown.svelte';
	import { PaletaGame } from './game.svelte.ts';
	import { bestAndWorst, type Highlight } from './highlights.ts';
	import Highlights from './Highlights.svelte';
	import MemorizeScreen from './MemorizeScreen.svelte';
	import ModePicker from './ModePicker.svelte';
	import PaintScreen from './PaintScreen.svelte';
	import ResultPair from './ResultPair.svelte';
	import RoundDialog from './RoundDialog.svelte';
	import RoundRow from './RoundRow.svelte';
	import { preloadItems, SWATCHES } from './swatches.ts';
	import TimerBar from '#lib/components/TimerBar.svelte';

	// Paleta sozinho: escolhe modo e rodadas e joga no próprio ritmo (o ajuste não tem tempo).
	interface Props {
		/** "Voltar" na escolha: sai do modo sozinho. */
		onexit: () => void;
	}

	let { onexit }: Props = $props();

	const info = getGame('paleta');
	const game = new PaletaGame();
	const Swatch = $derived(SWATCHES[game.mode.id]);

	// Figuras de todas as rodadas começam a baixar assim que a partida é sorteada.
	$effect(() => {
		const plan = game.plan;
		if (plan) preloadItems(game.mode.id, plan.rounds.map((r) => r.item));
	});

	/** Dentro da partida a tela muda a cada fase e a cada rodada. */
	const screenKey = $derived(game.stage === 'playing' ? `${game.screen}-${game.round}` : game.screen);

	// Relógio: durante a partida, avança o estado a cada quadro.
	$effect(() => {
		if (game.stage !== 'playing') return;
		let frame = requestAnimationFrame(function loop() {
			game.tick();
			frame = requestAnimationFrame(loop);
		});
		return () => cancelAnimationFrame(frame);
	});

	// Tela acesa durante a partida.
	$effect(() => {
		if (game.stage !== 'playing') return;
		return keepScreenOn();
	});

	const points = (n: number) => n.toLocaleString('pt-BR');
	const isLastRound = $derived(game.round + 1 >= game.rounds);
	const roundScore = $derived(game.scores[game.round]);
	const roundGuess = $derived(game.guesses[game.round]);

	// Resumo: tocar numa linha abre a comparação grande daquela rodada.
	let detailIndex = $state<number | null>(null);
	const detail = $derived.by(() => {
		if (detailIndex === null || !game.plan) return null;
		const round = game.plan.rounds[detailIndex];
		const guess = game.guesses[detailIndex];
		const score = game.scores[detailIndex];
		if (!round || !guess || score === undefined) return null;
		return { number: detailIndex + 1, round, guess, score };
	});

	// Destaques: a sua melhor e a sua pior rodada.
	const highlights = $derived.by(() => {
		const rounds = game.plan?.rounds ?? [];
		return bestAndWorst(
			game.scores.flatMap((score, i): Highlight[] => {
				const round = rounds[i];
				const guess = game.guesses[i];
				if (!round || !guess) return [];
				const { target, item, label } = round;
				return [{ round: i, name: null, score, target, guess, item, label: label ?? null }];
			})
		);
	});

	function playAgain() {
		detailIndex = null;
		game.playAgain();
	}
</script>

<GameHeader
	title={info.name}
	color={info.color}
	confirmLeave={game.inMatch}
	leaveTitle="Vai sair mesmo?"
	leaveText="Essa partida se perde."
>
	{#if game.stage === 'playing'}
		<Chip>{game.screen === 'summary' ? 'Fim' : `${game.round + 1}/${game.rounds}`}</Chip>
	{/if}
</GameHeader>

<div class="stage">
	{#key screenKey}
		<div class="screen" {@attach settleTaps} in:screenIn out:screenOut>
			{#if game.screen === 'setup'}
				<section class="flow">
					<ModePicker
						mode={game.mode.id}
						rounds={game.rounds}
						onmode={(id) => game.setMode(id)}
						onrounds={(n) => game.setRounds(n)}
					/>
					<div class="actions">
						<Button block onclick={() => game.start()}>Começar</Button>
						<Button block variant="white" onclick={onexit}>Voltar</Button>
					</div>
				</section>
			{:else if game.screen === 'count'}
				<Countdown remainingMs={game.remainingMs ?? 0} />
			{:else if game.screen === 'show' && game.currentRound}
				<MemorizeScreen mode={game.mode.id} target={game.currentRound.target} item={game.currentRound.item}>
					{#snippet timer()}
						{#if game.remainingMs !== null && game.phaseMs}
							<TimerBar remainingMs={game.remainingMs} totalMs={game.phaseMs} />
						{/if}
					{/snippet}
				</MemorizeScreen>
			{:else if game.screen === 'adjust' && game.currentRound}
				<PaintScreen
					mode={game.mode.id}
					item={game.currentRound.item}
					label={game.currentRound.label ?? null}
					guess={game.guess}
					locked={false}
					lockText="Travar"
					onguess={(hsv) => game.setGuess(hsv)}
					onlock={() => game.lock()}
				>
					{#snippet top()}
						<p class="hint">Sem pressa. Trave quando achar que acertou.</p>
					{/snippet}
				</PaintScreen>
			{:else if game.screen === 'result' && game.currentRound && roundGuess && roundScore !== undefined}
				<section class="round">
					{#if game.currentRound.label}
						<p class="round-label">{game.currentRound.label}</p>
					{/if}
					<ResultPair
						mode={game.mode.id}
						target={game.currentRound.target}
						guess={roundGuess}
						item={game.currentRound.item}
					/>
					<Card color={scoreTier(roundScore)}>
						<div class="score">
							<p class="score-number">{points(roundScore)}</p>
							<p class="score-of">de 1.000</p>
							<p class="score-reaction">{scoreReaction(roundScore)}</p>
						</div>
					</Card>
					<div class="bottom">
						<Button block onclick={() => game.next()}>{isLastRound ? 'Ver resumo' : 'Próxima'}</Button>
					</div>
				</section>
			{:else if game.screen === 'summary' && game.plan}
				{@const plan = game.plan}
				<section class="flow">
					<Card color="yellow">
						<div class="score">
							<p class="score-of">Total</p>
							<p class="score-number">{points(game.total)}</p>
							<p class="score-of">de {points(game.rounds * 1000)}</p>
						</div>
					</Card>
					{#if highlights}
						<Highlights
							mode={game.mode.id}
							best={highlights.best}
							worst={highlights.worst}
							onopen={(i) => (detailIndex = i)}
						/>
					{/if}
					<p class="hint">Em cada linha: a cor certa à esquerda, a sua à direita. Toque numa linha pra ver maior.</p>
					<ol class="rows">
						{#each game.scores as score, i (i)}
							{@const round = plan.rounds[i]}
							{@const guess = game.guesses[i]}
							{#if round && guess}
								<RoundRow
									mode={game.mode.id}
									number={i + 1}
									target={round.target}
									{guess}
									item={round.item}
									label={round.label ?? null}
									onclick={() => (detailIndex = i)}
								>
									{#snippet trailing()}{points(score)}{/snippet}
								</RoundRow>
							{/if}
						{/each}
					</ol>
					<Button block onclick={playAgain}>Jogar de novo</Button>
					{#if detail}
						<RoundDialog labelledby="paleta-detail-title" onclose={() => (detailIndex = null)}>
							<div class="detail-head" id="paleta-detail-title">
								<p class="label">Rodada {detail.number} de {game.rounds}</p>
								{#if detail.round.label}
									<p class="round-label">{detail.round.label}</p>
								{/if}
							</div>
							<div class="detail-pair">
								<div class="detail-item">
									<p class="pair-label">Era essa</p>
									<div class="detail-swatch">
										<Swatch color={rgb8ToCss(detail.round.target)} item={detail.round.item} size="big" />
									</div>
								</div>
								<div class="detail-item">
									<p class="pair-label">Você fez</p>
									<div class="detail-swatch">
										<Swatch color={rgb8ToCss(detail.guess)} item={detail.round.item} size="big" />
									</div>
								</div>
							</div>
							<Card color={scoreTier(detail.score)} padding="md">
								<div class="detail-score">
									<p class="detail-points">{points(detail.score)}</p>
									<div>
										<p class="score-of">de 1.000</p>
										<p class="detail-reaction">{scoreReaction(detail.score)}</p>
									</div>
								</div>
							</Card>
						</RoundDialog>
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

	.flow {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.hint {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.round {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-4);
	}

	.bottom {
		margin-top: auto;
	}

	.round-label {
		font-size: var(--text-xl);
		font-weight: 700;
		line-height: 1.1;
		text-align: center;
	}

	.pair-label {
		font-size: var(--text-sm);
		font-weight: 500;
		text-align: center;
	}

	.score {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	.score-number {
		font-size: var(--text-display);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.03em;
	}

	.score-of {
		font-weight: 500;
	}

	.score-reaction {
		margin-top: var(--space-2);
		font-size: var(--text-lg);
		font-weight: 700;
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Comparação grande de uma rodada: as duas cores empilhadas, cada uma com a largura toda. */
	.detail-head {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		text-align: center;
	}

	.detail-pair {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 0;
	}

	.detail-item {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-1);
		min-height: 7rem;
	}

	.detail-swatch {
		display: flex;
		flex: 1;
		min-height: 0;
	}

	.detail-score {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.detail-points {
		font-size: var(--text-2xl);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 1;
	}

	.detail-reaction {
		font-weight: 700;
	}
</style>
