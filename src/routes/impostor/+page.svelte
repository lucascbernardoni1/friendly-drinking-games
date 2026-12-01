<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import GameHeader from '#lib/components/GameHeader.svelte';
	import PassDevice from '#lib/components/PassDevice.svelte';
	import PlayerSetup from '#lib/components/PlayerSetup.svelte';
	import { ImpostorGame } from '#lib/games/impostor/game.svelte.ts';
	import type { ImpostorPhase } from '#lib/games/impostor/types.ts';
	import { getGame } from '#lib/games/index.ts';
	import { roster } from '#lib/players.svelte.ts';
	import { pageTitle } from '#lib/site.ts';
	import { screenIn, screenOut } from '#lib/utils/motion.ts';

	const info = getGame('impostor');
	const game = new ImpostorGame();

	// A lista global só existe no navegador: o setup aparece depois de carregá-la.
	onMount(() => roster.load());

	function start(names: string[]) {
		roster.save(names);
		game.start(names);
	}

	/** Troca de tela a cada fase e, na distribuição, a cada jogador. */
	const screen = $derived(`${game.phase}-${game.round}-${game.handIndex}`);

	/** Fases em que sair perde a rodada (no lobby e na revelação não há nada a perder). */
	const LEAVE_PHASES: readonly ImpostorPhase[] = [
		'pick-out',
		'pass-out',
		'preview',
		'custom',
		'pick-impostor',
		'pass',
		'word',
		'discuss'
	];
	const inRound = $derived(LEAVE_PHASES.includes(game.phase));

	/** "Revelar impostor" pede confirmação; vale só para a tela em que foi tocado. */
	let confirmingOn = $state<string | null>(null);
	const confirming = $derived(confirmingOn === screen);
</script>

<svelte:head>
	<title>{pageTitle(info.name)}</title>
</svelte:head>

<GameHeader
	title={info.name}
	color={info.color}
	confirmLeave={inRound}
	leaveMessage="Vai sair mesmo? A rodada se perde."
>
	{#if game.phase !== 'setup'}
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
						initialNames={game.players.length > 0 ? game.players : roster.names}
						startLabel="Bora"
						onstart={start}
					/>
				{/if}
			{:else if game.phase === 'lobby'}
				<section class="flow">
					<Card color={info.color} padding="xl">
						<div class="centered">
							<h2 class="title">Rodada {game.round}</h2>
							<p class="lead">Todo mundo recebe a mesma palavra. Menos um, que nem sabe.</p>
						</div>
						<Button block variant="white" onclick={() => game.startRound()}>Começar</Button>
					</Card>
					<div class="actions">
						<Button
							block
							variant="white"
							disabled={!game.canSitOut}
							onclick={() => game.chooseOut()}
						>
							Alguém fica de fora
						</Button>
						{#if !game.canSitOut}
							<p class="hint">Precisa de 4 pessoas pra alguém ficar de fora.</p>
						{/if}
						<Button block variant="white" onclick={() => game.changePlayers()}>
							Trocar jogadores
						</Button>
					</div>
				</section>
			{:else if game.phase === 'pass' && game.hand && game.deal}
				<PassDevice
					playerName={game.hand.name}
					color={info.color}
					context={`Rodada ${game.round} · ${game.handIndex + 1} de ${game.deal.hands.length}`}
					oncontinue={() => game.showWord()}
				/>
			{:else if game.phase === 'word' && game.hand}
				<!-- Igual para todo mundo: só a palavra muda. Nada que diga se é a real ou a falsa. -->
				<section class="full">
					<Card padding="xl">
						<div class="centered grow">
							<p class="label">Sua palavra</p>
							<p class="big">{game.hand.word}</p>
							<p class="hint">Guarda pra você. Nada de cara de susto.</p>
						</div>
						<Button block onclick={() => game.hideWord()}>Já vi, esconder</Button>
					</Card>
				</section>
			{:else if game.phase === 'discuss' && game.deal}
				<section class="flow">
					<Card color={info.color} padding="xl">
						<div class="centered">
							<h2 class="title">Todo mundo viu!</h2>
							<p class="lead"><strong>{game.deal.starter}</strong> começa perguntando.</p>
							<p>Perguntem, desconfiem e, quando a galera topar: 1, 2, 3 e já!</p>
							{#if game.outName}
								<Chip>{game.outName} tá de fora nessa</Chip>
							{/if}
						</div>
					</Card>
					{#if confirming}
						<!-- "Ainda não" fica onde estava o botão: um toque duplo não revela sem querer. -->
						<div class="actions" role="group" aria-labelledby="confirm-title">
							<p id="confirm-title" class="confirm-title">Já votaram?</p>
							<Button block variant="white" onclick={() => (confirmingOn = null)}>Ainda não</Button>
							<Button block onclick={() => game.reveal()}>Revelar</Button>
						</div>
					{:else}
						<Button block onclick={() => (confirmingOn = screen)}>Revelar impostor</Button>
					{/if}
				</section>
			{:else if game.phase === 'reveal' && game.deal}
				<section class="flow">
					<Card color={info.color} padding="xl">
						<div class="centered">
							<p class="label">O impostor era</p>
							<p class="big">{game.deal.impostor}</p>
						</div>
						<dl class="words">
							<div class="word-row">
								<dt class="label">Palavra da galera</dt>
								<dd class="word">{game.deal.real}</dd>
							</div>
							<div class="word-row">
								<dt class="label">Palavra do impostor</dt>
								<dd class="word">{game.deal.fake}</dd>
							</div>
						</dl>
					</Card>
					<Button block onclick={() => game.nextRound()}>Próxima rodada</Button>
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

	/* Tela cheia como a de passar o celular: conteúdo no meio, botão embaixo. */
	.full {
		display: grid;
		flex: 1;
		padding-bottom: var(--space-2);
	}

	.centered {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		text-align: center;
	}

	.grow {
		margin-block: auto;
		padding-block: var(--space-6);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.title {
		font-size: var(--text-2xl);
		line-height: 1.1;
	}

	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.big {
		max-width: 100%;
		font-size: var(--text-display);
		font-weight: 700;
		line-height: 1;
		overflow-wrap: anywhere;
	}

	.hint {
		font-size: var(--text-sm);
	}

	.actions .hint {
		color: var(--ink-soft);
		text-align: center;
	}

	.confirm-title {
		font-size: var(--text-lg);
		font-weight: 700;
		text-align: center;
	}

	.words {
		display: grid;
		gap: var(--space-3);
		margin: 0;
	}

	.word-row {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius);
	}

	.word {
		margin: 0;
		font-size: var(--text-xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}
</style>
