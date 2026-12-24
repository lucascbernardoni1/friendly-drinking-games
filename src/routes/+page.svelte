<script lang="ts">
	import { resolve } from '$app/paths';
	import { MediaQuery } from 'svelte/reactivity';
	import heroLogo from '#lib/assets/friendly-drinking-games.webp';
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import { games, isAvailable, type GameId } from '#lib/games/index.ts';
	import { previews } from '#lib/games/previews.ts';
	import GameCard, { type PlayMode } from '#lib/home/GameCard.svelte';
	import { latestNewsDate } from '#lib/novidades/logic.ts';
	import { pageTitle } from '#lib/site.ts';
	import { formatAsOf } from '#lib/utils/format.ts';

	/** A grade tem 2 linhas de 3; o que sobrar depois dos jogos vira "Em breve". */
	const GRID_SLOTS = 6;
	const comingSoon = Math.max(0, GRID_SLOTS - games.length);
	// `number` explícito: com o registro `as const`, o tamanho vira um tipo literal.
	const total: number = games.length;
	const gameCount = `${total} ${total === 1 ? 'jogo' : 'jogos'}`;

	// O layout (Vitrine ≥ 40rem, Sanfona abaixo) sai do CSS. Aqui só se decide quando as prévias tocam:
	// no hover com mouse, enquanto visíveis em tela larga sem mouse, ou só a do jogo aberto na Sanfona.
	const wide = new MediaQuery('(min-width: 40rem)');
	const canHover = new MediaQuery('(hover: hover)');
	const playMode: PlayMode = $derived(!wide.current ? 'open' : canHover.current ? 'hover' : 'visible');

	/** Sanfona: jogo aberto (null = todos fechados). Começa no primeiro disponível; tocar no aberto fecha. */
	let openId = $state<GameId | null>(games.find(isAvailable)?.id ?? null);

	function toggle(id: GameId) {
		openId = openId === id ? null : id;
	}
</script>

<svelte:head>
	<title>{pageTitle()}</title>
</svelte:head>

<header class="intro">
	<!-- Logo em imagem (rótulos coloridos com borda e sombra próprias, fundo transparente). -->
	<h1 class="logo">
		<img src={heroLogo} alt="Friendly drinking games" width="991" height="923" fetchpriority="high" />
	</h1>
	<div class="pitch">
		<p class="title">Mini games pra jogar com a galera.</p>
		<p class="lede">Jogos rápidos pra animar o rolê: perguntas, chutes, blefe e cores. Escolha um e bora.</p>
		<div class="chips">
			<Chip>{gameCount}</Chip>
			<Chip>Sem instalar nada</Chip>
		</div>
		<div class="news">
			<Button href={resolve('novidades/')} variant="white">Novidades · {formatAsOf(latestNewsDate)}</Button>
		</div>
	</div>
</header>

<section class="games-section" aria-labelledby="games-title">
	<h2 id="games-title">Escolha o jogo</h2>
	<ul class="games">
		{#each games as game, index (game.id)}
			<GameCard
				{game}
				preview={previews[game.id]}
				{index}
				open={openId === game.id}
				ontoggle={() => toggle(game.id)}
				{playMode}
			/>
		{/each}
		{#each { length: comingSoon }, i (i)}
			<li class="soon" style:--i={games.length + i}>
				<span class="lock" aria-hidden="true">🔒</span>
				<span>Em breve</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* Celular: logo pequena ao lado do título; descrição e etiquetas embaixo, na largura toda. */
	.intro {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3) var(--space-4);
	}

	.pitch {
		display: contents;
	}

	.logo img {
		display: block;
		width: 100%;
		height: auto;
	}

	.title {
		font-size: 1.45rem;
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.05;
		text-wrap: balance;
	}

	.lede,
	.chips,
	.news {
		grid-column: 1 / -1;
	}

	.lede {
		font-weight: 500;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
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
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Vaga sem jogo: visual de desabilitado do tema, com borda tracejada de "vaga". */
	.soon {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--tap-size);
		padding: var(--space-3);
		background: var(--bg);
		border: 3px dashed var(--ink);
		border-radius: var(--radius);
		color: var(--ink-soft);
		font-weight: 700;
	}

	.lock {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border: var(--border-thin);
		border-radius: var(--radius);
		font-size: var(--text-lg);
		line-height: 1;
	}

	/* Celular: título da seção só para leitor de tela (mesmo efeito da classe global .visually-hidden)
	   e uma única vaga "Em breve". */
	@media (width < 40rem) {
		h2 {
			position: absolute;
			width: 1px;
			height: 1px;
			padding: 0;
			margin: -1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
			white-space: nowrap;
			border: 0;
		}

		.soon ~ .soon {
			display: none;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.soon {
			animation: rise 650ms var(--ease-spring) both;
			animation-delay: calc(var(--i) * 70ms);
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 32px;
		}
	}

	/* ---------- Vitrine ---------- */
	@media (min-width: 40rem) {
		/* Folga para o adesivo "Em manutenção", que passa da borda de cima do card. */
		.games-section {
			gap: var(--space-5);
		}

		.intro {
			grid-template-columns: auto 1fr;
			gap: var(--space-6);
		}

		.pitch {
			display: grid;
			gap: var(--space-3);
		}

		.logo img {
			width: 15rem;
		}

		.title {
			font-size: var(--text-2xl);
		}

		.lede {
			font-size: var(--text-base);
		}

		.games {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			/* Linhas da mesma altura: a grade fica 3×2 de verdade, mesmo com vagas "Em breve". */
			grid-auto-rows: 1fr;
			gap: var(--space-5);
		}

		.soon {
			flex-direction: column;
		}
	}
</style>
