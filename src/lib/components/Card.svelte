<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLAttributes } from 'svelte/elements';
	import type { SurfaceColor } from '#lib/types.ts';

	interface Props extends Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'> {
		/** Cor de fundo cheia. O texto é sempre --ink. */
		color?: SurfaceColor;
		/** Tag HTML do card (ex.: 'li' dentro de uma lista, 'section' para um bloco da página). */
		as?: 'div' | 'section' | 'article' | 'li' | 'header';
		/** Espaço interno: 'md' para linhas de lista, 'lg' (padrão) para blocos, 'xl' para hero. */
		padding?: 'md' | 'lg' | 'xl';
		class?: ClassValue;
		children: Snippet;
	}

	let {
		color = 'white',
		as = 'div',
		padding = 'lg',
		class: className,
		children,
		...rest
	}: Props = $props();
</script>

<svelte:element this={as} class={['card', color, `pad-${padding}`, className]} {...rest}>
	{@render children()}
</svelte:element>

<style>
	/* Coluna com espaçamento entre filhos. Para outro layout, envolva o conteúdo num elemento seu. */
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		background: var(--card-bg);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		color: var(--ink);
	}

	.pad-md {
		padding: var(--space-3) var(--space-4);
	}

	.pad-lg {
		padding: var(--space-5);
	}

	.pad-xl {
		padding: var(--space-6) var(--space-5);
	}

	@media (min-width: 40rem) {
		.pad-xl {
			padding: var(--space-7) var(--space-6);
		}
	}

	.white {
		--card-bg: var(--white);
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
</style>
