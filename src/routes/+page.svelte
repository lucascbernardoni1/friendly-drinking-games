<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import { formatPlayerRange, games } from '#lib/games/index.ts';
	import { SITE_NAME, pageTitle } from '#lib/site.ts';
</script>

<svelte:head>
	<title>{pageTitle()}</title>
</svelte:head>

<header class="site-header">
	<span class="logo">{SITE_NAME}.</span>
</header>

<Card as="section" color="yellow" padding="xl" aria-labelledby="hero-title">
	<div class="hero">
		<span class="sticker"><Chip color="pink">passa o celular</Chip></span>
		<h1 id="hero-title">Quem perder paga a pizza.</h1>
		<p>Sem cadastro, é só mandar o link.</p>
	</div>
</Card>

<section class="games-section" aria-labelledby="games-title">
	<h2 id="games-title">Escolhe o jogo</h2>
	<ul class="games">
		{#each games as game (game.id)}
			<Card as="li" color={game.color}>
				<div class="game-top">
					<span class="emoji" aria-hidden="true">{game.emoji}</span>
					<Chip>{formatPlayerRange(game)}</Chip>
				</div>
				<h3 class="name">{game.name}</h3>
				<p class="description">{game.description}</p>
				<Button
					href={resolve(game.route)}
					variant="white"
					block
					aria-label={`Jogar ${game.name}`}
				>
					Jogar
				</Button>
			</Card>
		{/each}
	</ul>
</section>

<style>
	.site-header {
		display: flex;
		align-items: center;
		min-height: var(--tap-size);
	}

	.logo {
		font-size: var(--text-xl);
		font-weight: 700;
		letter-spacing: -0.04em;
		line-height: 1;
	}

	.hero {
		display: grid;
		justify-items: start;
		gap: var(--space-4);
	}

	/* Etiqueta torta, tipo adesivo (estática: não é animação). */
	.sticker {
		display: inline-flex;
		transform: rotate(-3deg);
	}

	h1 {
		max-width: 14ch;
		font-size: var(--text-display);
		line-height: 0.95;
		letter-spacing: -0.035em;
	}

	.hero p {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.games-section {
		display: grid;
		gap: var(--space-4);
	}

	h2 {
		font-size: var(--text-xl);
	}

	.games {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--space-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 40rem) {
		.games {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.game-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.emoji {
		display: grid;
		place-items: center;
		width: var(--tap-size);
		height: var(--tap-size);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		font-size: 1.75rem;
		line-height: 1;
	}

	.name {
		margin-top: var(--space-2);
		font-size: var(--text-2xl);
	}

	/* Cresce para empurrar o botão ao fim do card, alinhando cards de alturas diferentes no grid. */
	.description {
		flex: 1;
		margin-bottom: var(--space-2);
		font-weight: 500;
	}
</style>
