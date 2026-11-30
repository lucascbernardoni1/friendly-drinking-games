<script lang="ts">
	import { resolve } from '$app/paths';
	import Card from '#lib/components/Card.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import { formatPlayerRange, games } from '#lib/games/index.ts';
	import { SITE_NAME, pageTitle } from '#lib/site.ts';

	/** A grade tem 2 linhas de 3; o que sobrar depois dos jogos vira "Em breve". */
	const GRID_SLOTS = 6;
	const comingSoon = Math.max(0, GRID_SLOTS - games.length);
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
			<li>
				<!-- O card inteiro é o link: um alvo de toque só, inclusive no card compacto do celular. -->
				<a
					class={['game', game.color]}
					href={resolve(game.route)}
					aria-label={`Jogar ${game.name}`}
					aria-describedby={`game-${game.id}-description`}
				>
					<span class="game-top">
						<span class="emoji" aria-hidden="true">{game.emoji}</span>
						<span class="wide-only"><Chip>{formatPlayerRange(game)}</Chip></span>
					</span>
					<span class="name">{game.name}</span>
					<span class="description wide-only" id={`game-${game.id}-description`}>
						{game.description}
					</span>
					<span class="play wide-only" aria-hidden="true">Jogar</span>
				</a>
			</li>
		{/each}
		{#each { length: comingSoon }, index (index)}
			<li class="soon">
				<span class="emoji" aria-hidden="true">🔒</span>
				<span class="name">Em breve</span>
			</li>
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
		grid-template-columns: repeat(3, minmax(0, 1fr));
		/* Linhas da mesma altura: a grade fica 3×2 de verdade, mesmo com vagas "Em breve". */
		grid-auto-rows: 1fr;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.games > li {
		display: flex;
		min-width: 0;
	}

	/* Card compacto (celular): emoji + nome, centralizados. */
	.game,
	.soon {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-2);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		text-align: center;
	}

	.game {
		background: var(--card-bg);
		box-shadow: var(--shadow);
		text-decoration: none;
		touch-action: manipulation;
		transition:
			transform 120ms ease-out,
			box-shadow 120ms ease-out;
	}

	.pink {
		--card-bg: var(--pink);
	}

	.yellow {
		--card-bg: var(--yellow);
	}

	.blue {
		--card-bg: var(--blue);
	}

	.teal {
		--card-bg: var(--teal);
	}

	.orange {
		--card-bg: var(--orange);
	}

	/* Mesmo padrão do Button: sobe no hover, afunda no toque. */
	@media (hover: hover) {
		.game:hover {
			box-shadow: var(--shadow-lg);
		}
	}

	.game:active {
		box-shadow: none;
	}

	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.game:hover {
			transform: translate(-1px, -1px);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.game:active {
			transform: translate(4px, 4px);
		}
	}

	/* Vaga sem jogo: visual de desabilitado do tema, com borda tracejada de "vaga". */
	.soon {
		justify-content: center;
		border-style: dashed;
		background: var(--bg);
		color: var(--ink-soft);
	}

	.game-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.emoji {
		display: grid;
		flex-shrink: 0;
		place-items: center;
		width: var(--tap-size);
		height: var(--tap-size);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		font-size: 1.75rem;
		line-height: 1;
	}

	.soon .emoji {
		background: var(--bg);
		border: var(--border-thin);
		font-size: var(--text-lg);
	}

	.name {
		font-size: var(--text-base);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	.wide-only {
		display: none;
	}

	/* Card completo (tela larga): chip, descrição e "Jogar". */
	@media (min-width: 40rem) {
		.games {
			gap: var(--space-5);
		}

		.game {
			align-items: stretch;
			gap: var(--space-3);
			padding: var(--space-5);
			text-align: left;
		}

		.game .wide-only {
			display: flex;
		}

		.game .name {
			margin-top: var(--space-2);
			font-size: var(--text-2xl);
		}

		.soon .name {
			font-size: var(--text-lg);
		}

		/* Cresce para empurrar o "Jogar" ao fim do card, alinhando cards de alturas diferentes. */
		.description {
			flex: 1;
			margin-bottom: var(--space-2);
			font-weight: 500;
		}

		/* Só visual (o link é o card todo): mesma cara do Button branco. */
		.play {
			align-items: center;
			justify-content: center;
			min-height: var(--tap-size);
			padding: var(--space-3) var(--space-5);
			background: var(--white);
			border: var(--border);
			border-radius: var(--radius);
			box-shadow: var(--shadow-sm);
			font-size: var(--text-base);
			font-weight: 700;
		}
	}
</style>
