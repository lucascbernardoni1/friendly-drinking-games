<script lang="ts">
	import Chip from '#lib/components/Chip.svelte';
	import type { SurfaceColor } from '#lib/types.ts';
	import type { TarjaTokenView } from './types.ts';

	/**
	 * Dossiê confidencial do Tarja preta:
	 * - `tokens`: exibição somente leitura (Detetive vê barras pretas sem texto; Censores/Revelação veem palavras riscadas).
	 * - `words` + `hidden` + `ontoggle`: modo interativo de edição de tarjas para os censores.
	 */
	interface Props {
		categoryName?: string;
		categoryColor?: SurfaceColor;
		stamp?: string;
		stampColor?: SurfaceColor;
		/** Modo somente leitura (palpite, histórico de tentativas ou galeria). */
		tokens?: readonly TarjaTokenView[];
		/** Modo interativo: lista de palavras da pista. */
		words?: readonly string[];
		/** Índices censurados no modo interativo. */
		hidden?: readonly number[];
		/** Desabilita os botões de edição (ex.: após travar ou tempo esgotado). */
		disabled?: boolean;
		/** Destaque visual nas palavras visíveis (ex.: 'teal' quando acertou). */
		highlight?: 'yellow' | 'teal' | 'white';
		/** Layout mais compacto para cards secundários (galeria/tentativas). */
		compact?: boolean;
		ontoggle?: (index: number) => void;
	}

	let {
		categoryName,
		categoryColor = 'blue',
		stamp,
		stampColor = 'yellow',
		tokens,
		words,
		hidden = [],
		disabled = false,
		highlight = 'yellow',
		compact = false,
		ontoggle
	}: Props = $props();

	const hiddenSet = $derived(new Set(hidden));
	const visibleCount = $derived(words ? words.length - hiddenSet.size : 0);
	const isInteractive = $derived(words !== undefined && ontoggle !== undefined);
</script>

<div class={['dossier', { compact }]}>
	{#if categoryName || stamp}
		<div class="header">
			{#if categoryName}<Chip color={categoryColor}>{categoryName}</Chip>{/if}
			{#if stamp}<Chip color={stampColor}>{stamp}</Chip>{/if}
		</div>
	{/if}

	{#if isInteractive && words}
		<div class="words interactive" role="group" aria-label="Palavras da pista para censurar">
			{#each words as word, index (index)}
				{@const isRedacted = hiddenSet.has(index)}
				{@const lockedLast = !isRedacted && visibleCount <= 1}
				<button
					type="button"
					class={['word-btn', { redacted: isRedacted, locked: lockedLast }]}
					aria-pressed={isRedacted}
					disabled={disabled || lockedLast}
					onclick={() => ontoggle?.(index)}
				>
					<span class="word-label">{word}</span>
					{#if isRedacted}<span class="visually-hidden"> (tarjada)</span>{/if}
					{#if lockedLast}<span class="visually-hidden"> (última palavra visível)</span>{/if}
				</button>
			{/each}
		</div>
	{:else if tokens}
		<p class={['words readonly', `hl-${highlight}`]}>
			{#each tokens as token, index (index)}
				{#if token.redacted && token.text === null}
					<span class={['bar', `size-${token.size}`]}>
						<span class="visually-hidden">palavra censurada</span>
					</span>
				{:else if token.redacted}
					<span class="redacted-reveal">
						{token.text}<span class="visually-hidden"> (censurada)</span>
					</span>
				{:else}
					<span class="exposed">{token.text}</span>
				{/if}
			{/each}
		</p>
	{/if}
</div>

<style>
	.dossier {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}

	.dossier.compact {
		gap: var(--space-2);
		padding: var(--space-3);
		box-shadow: var(--shadow-sm);
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.words {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		line-height: 1.3;
	}

	.compact .words {
		gap: var(--space-1) var(--space-2);
		font-size: var(--text-sm);
	}

	.word-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--tap-size);
		padding: var(--space-1) var(--space-3);
		background: var(--yellow);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 700;
		cursor: pointer;
		touch-action: manipulation;
	}

	.word-btn.redacted {
		background: var(--bg);
		border-style: dashed;
		box-shadow: none;
		color: var(--ink-soft);
		font-weight: 500;
	}

	.word-btn.redacted .word-label {
		text-decoration: line-through 3px var(--ink);
	}

	.word-btn:disabled {
		cursor: not-allowed;
	}

	.word-btn.locked {
		background: var(--teal);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
	}

	.word-btn:disabled:not(.locked):not(.redacted) {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
	}

	.word-btn:active:not(:disabled) {
		box-shadow: none;
	}

	/* Barra sólida de tarja preta vista pelo Detetive (sem texto algum dentro). */
	.bar {
		display: inline-block;
		height: 1.5em;
		background: var(--ink);
		border-radius: var(--radius-sm);
		vertical-align: middle;
	}

	.size-sm {
		width: 2.4em;
	}

	.size-md {
		width: 4.5em;
	}

	.size-lg {
		width: 6.8em;
	}

	.exposed {
		display: inline-block;
		padding: 0.15em 0.45em;
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		color: var(--ink);
		font-weight: 700;
	}

	.hl-yellow .exposed {
		background: var(--yellow);
	}

	.hl-teal .exposed {
		background: var(--teal);
	}

	.hl-white .exposed {
		background: var(--white);
	}

	.redacted-reveal {
		display: inline-block;
		padding: 0.15em 0.35em;
		background: var(--bg);
		border: 1.5px dashed var(--ink);
		border-radius: var(--radius-sm);
		color: var(--ink-soft);
		font-weight: 500;
		text-decoration: line-through 2.5px var(--ink);
	}

	@media (prefers-reduced-motion: no-preference) {
		.word-btn {
			transition:
				transform 100ms ease-out,
				box-shadow 100ms ease-out,
				background-color 120ms ease-out;
		}

		@media (hover: hover) {
			.word-btn:hover:not(:disabled) {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.word-btn:active:not(:disabled) {
			transform: translate(2px, 2px);
			box-shadow: none;
		}
	}
</style>
