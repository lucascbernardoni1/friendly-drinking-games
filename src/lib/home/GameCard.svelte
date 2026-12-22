<script module lang="ts">
	/** Quando a prévia toca: com hover/foco · enquanto visível · aberto e visível (Sanfona). */
	export type PlayMode = 'hover' | 'visible' | 'open';
</script>

<script lang="ts">
	import type { Component } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { resolve } from '$app/paths';
	import Chip from '#lib/components/Chip.svelte';
	import { formatPlayerRange, isAvailable, type GameInfo } from '#lib/games/index.ts';
	import type { PreviewProps } from '#lib/types.ts';

	// Card de um jogo na home. A mesma marcação serve aos dois layouts, trocados por CSS:
	// Vitrine (≥ 40rem): o card inteiro é o link, a prévia roda no hover.
	// Sanfona (< 40rem): a linha do jogo é um botão que abre o painel com prévia, descrição e "Jogar".
	// Em manutenção: visual de desabilitado, sem link (Vitrine) e sem abrir (Sanfona), com o adesivo no canto.
	interface Props {
		game: GameInfo;
		/** Componente da prévia (de `games/previews.ts`). */
		preview: Component<PreviewProps>;
		/** Posição na lista: atraso da entrada em cascata. */
		index: number;
		/** Sanfona: este jogo está aberto. Na Vitrine não muda nada. */
		open: boolean;
		/** Sanfona: toque na linha do jogo. */
		ontoggle: () => void;
		playMode: PlayMode;
	}

	let { game, preview: Preview, index, open, ontoggle, playMode }: Props = $props();

	const maintenance = $derived(!isAvailable(game));

	let hovered = $state(false);
	let visible = $state(false);
	/** Em manutenção a prévia fica parada no quadro final. */
	const playing = $derived(
		!maintenance &&
			(playMode === 'hover' ? hovered : playMode === 'visible' ? visible : open && visible)
	);

	const panelId = $derived(`game-${game.id}-panel`);
	const descriptionId = $derived(`game-${game.id}-description`);

	/** Acompanha se o card está na tela: fora dela a prévia não roda. */
	const watchVisibility: Attachment<HTMLElement> = (node) => {
		const observer = new IntersectionObserver(
			([entry]) => {
				visible = entry?.isIntersecting ?? false;
			},
			{ threshold: 0.25 }
		);
		observer.observe(node);
		return () => observer.disconnect();
	};
</script>

<!-- Ícone do jogo. Decorativo: o nome vem logo ao lado. -->
{#snippet icon()}
	<span class="icon" aria-hidden="true">
		<img src={game.icon} alt="" width="128" height="128" />
	</span>
{/snippet}

<li
	class={['game', game.color, { open, maintenance }]}
	style:--i={index}
	onpointerenter={() => (hovered = true)}
	onpointerleave={() => (hovered = false)}
	onfocusin={() => (hovered = true)}
	onfocusout={() => (hovered = false)}
	{@attach watchVisibility}
>
	<!-- Sanfona: a linha do jogo abre e fecha o painel. -->
	<button
		type="button"
		class="toggle"
		aria-expanded={open}
		aria-controls={panelId}
		disabled={maintenance}
		onclick={ontoggle}
	>
		{@render icon()}
		<span class="toggle-name">{game.name}</span>
		<span class="toggle-chip"><Chip>{formatPlayerRange(game)}</Chip></span>
		<span class="chevron" aria-hidden="true"></span>
	</button>

	<!-- Vitrine: ícone e pessoas no topo do card. -->
	<div class="head">
		{@render icon()}
		<Chip>{formatPlayerRange(game)}</Chip>
	</div>

	<!-- Sanfona: .panel anima a altura, .panel-inner corta o conteúdo, .panel-body tem o espaçamento. -->
	<div class="panel" id={panelId}>
		<div class="panel-inner">
			<div class="panel-body">
				<div class="screen">
					<Preview {playing} />
				</div>
				<h3 class="name">{game.name}</h3>
				<p class="description" id={descriptionId}>{game.description}</p>
				{#if maintenance}
					<!-- Só o visual do "Jogar" desabilitado; quem diz o motivo é o adesivo. -->
					<span class="play off" aria-hidden="true">Jogar</span>
				{:else}
					<a
						class="play"
						href={resolve(game.route)}
						aria-label={`Jogar ${game.name}`}
						aria-describedby={descriptionId}
					>
						Jogar <span class="arrow" aria-hidden="true">→</span>
					</a>
				{/if}
			</div>
		</div>
	</div>

	{#if maintenance}
		<span class="sticker">Em manutenção</span>
	{:else if game.isNew}
		<span class="sticker new">Novo</span>
	{/if}
</li>

<style>
	.game {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: var(--card-bg);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		color: var(--ink);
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

	/* Em manutenção: desabilitado do tema (fundo --bg, sem sombra, texto --ink-soft). Depois das cores, para vencê-las. */
	.maintenance {
		--card-bg: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
	}

	/* Adesivo torto no canto superior direito, por cima da borda (o "Novo!" da versão Adesivos do mockup). */
	.sticker {
		position: absolute;
		top: -12px;
		right: -12px;
		z-index: 1;
		padding: 0.2rem 0.7rem;
		background: var(--yellow);
		border: var(--border);
		border-radius: var(--radius-pill);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-size: 0.85rem;
		font-weight: 700;
		line-height: 1.3;
		white-space: nowrap;
		/* Menos inclinado que o "Novo!" (10deg): o texto é longo e a ponta esquerda subiria até o título da seção. */
		transform: rotate(8deg);
		pointer-events: none;
	}

	/* "Novo": mesma etiqueta, com um brilho que cruza a pílula de tempos em tempos. */
	.new {
		overflow: hidden;
		background: var(--lime);
		transform: rotate(10deg);
	}

	@media (prefers-reduced-motion: no-preference) {
		.new::after {
			content: '';
			position: absolute;
			inset: 0 auto 0 0;
			width: 40%;
			background: var(--white);
			opacity: 0.8;
			transform: translateX(-150%) skewX(-20deg);
			animation: shiny 2.8s ease-in-out infinite;
		}

		@keyframes shiny {
			0%,
			55% {
				transform: translateX(-150%) skewX(-20deg);
			}
			100% {
				transform: translateX(350%) skewX(-20deg);
			}
		}
	}

	.icon {
		display: grid;
		flex-shrink: 0;
		place-items: center;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		line-height: 1;
		transition: transform 320ms var(--ease-spring);
	}

	/* A imagem vem cortada rente ao desenho; a folga até a borda é daqui. */
	.icon img {
		width: 78%;
		height: 78%;
		object-fit: contain;
	}

	/* Telinha da prévia; a cena usa em e acompanha o font-size daqui. */
	.screen {
		display: flex;
		align-items: center;
		padding: 0.7rem;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		font-size: 0.875rem;
		overflow: hidden;
	}

	.name {
		font-size: var(--text-xl);
	}

	.description {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	/* Cara do Button branco (mesmo padrão), mas é um link próprio: na Vitrine ele cobre o card todo. */
	.play {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-5);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-weight: 700;
		text-decoration: none;
		touch-action: manipulation;
	}

	.play.off {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
		cursor: not-allowed;
	}

	.arrow {
		display: inline-block;
		transition: transform 260ms var(--ease-spring);
	}

	/* ---------- Sanfona (celular) ---------- */
	@media (width < 40rem) {
		.head,
		.name {
			display: none;
		}

		/* A linha do jogo: ícone, nome, pessoas e a seta. */
		.toggle {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr) auto auto;
			align-items: center;
			gap: var(--space-2);
			width: 100%;
			min-height: var(--tap-size);
			padding: var(--space-3);
			background: none;
			border: 0;
			color: inherit;
			font: inherit;
			text-align: left;
			cursor: pointer;
			touch-action: manipulation;
		}

		.toggle:disabled {
			cursor: not-allowed;
		}

		/* Sem abrir, sem seta; ela só some (visibility) para as pessoas ficarem alinhadas com as outras linhas. */
		.maintenance .chevron {
			visibility: hidden;
		}

		/* O foco aparece no card: o contorno do botão sumiria em cima da borda preta. */
		.toggle:focus-visible {
			outline: none;
		}

		.game:has(.toggle:focus-visible) {
			outline: 3px solid var(--ink);
			outline-offset: 3px;
		}

		.icon {
			width: 2.5rem;
			height: 2.5rem;
			font-size: 1.25rem;
		}

		.toggle-name {
			font-size: 1.35rem;
			font-weight: 700;
			line-height: 1.1;
		}

		.toggle-chip {
			display: flex;
		}

		/* Seta em "V": aponta para baixo fechado e para cima aberto. */
		.chevron {
			width: 0.6rem;
			height: 0.6rem;
			margin: 0 0.3rem 0.3rem 0.1rem;
			border-right: var(--border);
			border-bottom: var(--border);
			transform: rotate(45deg);
			transition: transform 250ms var(--ease-spring);
		}

		.open .chevron {
			margin-bottom: -0.2rem;
			transform: rotate(-135deg);
		}

		/* Fechado: altura 0 e fora da árvore de acessibilidade (visibility), então o "Jogar" não recebe foco. */
		.panel {
			display: grid;
			grid-template-rows: 0fr;
		}

		.panel-inner {
			min-height: 0;
			overflow: hidden;
			opacity: 0;
			visibility: hidden;
		}

		.open .panel {
			grid-template-rows: 1fr;
		}

		.open .panel-inner {
			opacity: 1;
			visibility: visible;
		}

		.panel-body {
			display: flex;
			flex-direction: column;
			gap: var(--space-3);
			padding: 0 var(--space-3) var(--space-3);
		}

		.screen {
			height: 8.75rem;
		}
	}

	/* Telas bem estreitas (320px): o nome não cabe ao lado das pessoas, então elas descem para baixo dele. */
	@media (width < 24rem) {
		.toggle {
			grid-template-columns: auto minmax(0, 1fr) auto;
			grid-template-areas:
				'icon name chevron'
				'icon chip chevron';
			row-gap: var(--space-1);
		}

		.toggle .icon {
			grid-area: icon;
		}

		.toggle-name {
			grid-area: name;
		}

		.toggle-chip {
			grid-area: chip;
		}

		.chevron {
			grid-area: chevron;
		}
	}

	@media (width < 40rem) and (hover: hover) {
		.play:hover {
			box-shadow: var(--shadow-md);
		}
	}

	@media (width < 40rem) {
		.play:active {
			box-shadow: none;
		}
	}

	/* Abre e fecha suave; ao fechar, o conteúdo some (visibility) só no fim da transição. */
	@media (width < 40rem) and (prefers-reduced-motion: no-preference) {
		.panel {
			transition: grid-template-rows 220ms ease-out;
		}

		.panel-inner {
			transition:
				opacity 220ms ease-out,
				visibility 0s linear 220ms;
		}

		.open .panel-inner {
			transition:
				opacity 220ms ease-out,
				visibility 0s;
		}

		.play {
			transition:
				transform 120ms ease-out,
				box-shadow 120ms ease-out;
		}

		.play:active {
			transform: translate(2px, 2px);
		}
	}

	@media (width < 40rem) and (hover: hover) and (prefers-reduced-motion: no-preference) {
		.play:hover {
			transform: translate(-1px, -1px);
		}
	}

	/* Entrada em cascata ao montar a home. */
	@media (prefers-reduced-motion: no-preference) {
		.game {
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
		.toggle {
			display: none;
		}

		.game {
			gap: var(--space-3);
			padding: var(--space-5);
			transition:
				transform 240ms var(--ease-spring),
				box-shadow 240ms var(--ease-spring);
		}

		.head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--space-3);
		}

		.icon {
			width: 3rem;
			height: 3rem;
			font-size: 1.5rem;
		}

		/* Mesmo com o jogo "fechado" da sanfona, na Vitrine tudo aparece. */
		.panel {
			display: flex;
			flex: 1;
		}

		.panel-inner,
		.panel-body {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: var(--space-3);
		}

		.screen {
			height: 9rem;
		}

		.name {
			margin-top: var(--space-1);
		}

		.description {
			flex: 1;
		}

		/* O link cobre o card: o card inteiro é o alvo, sem interativo dentro de interativo. */
		.play::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: var(--radius);
		}

		.play:focus-visible {
			outline: none;
		}

		.game:has(.play:focus-visible) {
			outline: 3px solid var(--ink);
			outline-offset: 3px;
		}

		.game:active {
			box-shadow: none;
		}

		.maintenance {
			cursor: not-allowed;
		}
	}

	@media (min-width: 40rem) and (hover: hover) {
		.game:not(.maintenance):hover {
			box-shadow: var(--shadow-lg);
		}
	}

	@media (min-width: 40rem) and (hover: hover) and (prefers-reduced-motion: no-preference) {
		.game:not(.maintenance):hover {
			transform: translate(-2px, -2px);
		}

		.game:not(.maintenance):hover .icon {
			transform: rotate(-12deg) scale(1.12);
		}

		.game:hover .arrow {
			transform: translateX(6px);
		}
	}

	@media (min-width: 40rem) and (prefers-reduced-motion: no-preference) {
		.game:not(.maintenance):active {
			transform: translate(4px, 4px);
		}
	}
</style>
