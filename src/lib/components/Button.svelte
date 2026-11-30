<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { ButtonVariant } from '#lib/types.ts';

	interface BaseProps {
		/** Cor de fundo. O texto é sempre --ink. */
		variant?: ButtonVariant;
		/** Ocupa toda a largura disponível. */
		block?: boolean;
		/** Quadrado do tamanho de --tap-size, para um ícone só (passe `aria-label`). */
		square?: boolean;
		class?: ClassValue;
		children: Snippet;
	}

	/** Sem `href`: renderiza <button>. Com `href`: renderiza <a> com a mesma aparência. */
	type Props =
		| (BaseProps & Omit<HTMLButtonAttributes, 'class' | 'children'> & { href?: undefined })
		| (BaseProps & Omit<HTMLAnchorAttributes, 'class' | 'children'> & { href: string });

	let {
		variant = 'pink',
		block = false,
		square = false,
		class: className,
		children,
		...rest
	}: Props = $props();

	const classes = $derived(['btn', variant, { block, square }, className]);
</script>

{#if rest.href !== undefined}
	<a class={classes} {...rest}>
		{@render children()}
	</a>
{:else}
	<button class={classes} {...rest} type={rest.type ?? 'button'}>
		{@render children()}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-5);
		background: var(--btn-bg);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 700;
		line-height: 1.2;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
		user-select: none;
		touch-action: manipulation;
		transition:
			transform 120ms ease-out,
			box-shadow 120ms ease-out;
	}

	.pink {
		--btn-bg: var(--pink);
	}

	.yellow {
		--btn-bg: var(--yellow);
	}

	.blue {
		--btn-bg: var(--blue);
	}

	.teal {
		--btn-bg: var(--teal);
	}

	.white {
		--btn-bg: var(--white);
	}

	.block {
		display: flex;
		width: 100%;
	}

	.square {
		flex-shrink: 0;
		width: var(--tap-size);
		padding: 0;
		font-size: var(--text-lg);
	}

	@media (hover: hover) {
		.btn:hover:not(:disabled) {
			box-shadow: var(--shadow-md);
		}
	}

	/* Afunda: a sombra some e o botão ocupa o lugar dela. */
	.btn:active:not(:disabled) {
		box-shadow: none;
	}

	/* Translações só para quem não pediu menos movimento. */
	@media (prefers-reduced-motion: no-preference) and (hover: hover) {
		.btn:hover:not(:disabled) {
			transform: translate(-1px, -1px);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.btn:active:not(:disabled) {
			transform: translate(2px, 2px);
		}
	}

	.btn:disabled {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
		cursor: not-allowed;
	}
</style>
