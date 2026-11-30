<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SurfaceColor } from '#lib/types.ts';

	interface Props {
		/** Cor de fundo. O texto é sempre --ink. */
		color?: SurfaceColor;
		children: Snippet;
	}

	let { color = 'white', children }: Props = $props();
</script>

<!-- Etiqueta pequena e não interativa (ex.: "2–8 pessoas", "Rodada 1/5"). -->
<span class={['chip', color]}>{@render children()}</span>

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		width: fit-content;
		padding: 0.125rem var(--space-3);
		background: var(--chip-bg);
		border: var(--border-thin);
		border-radius: var(--radius-pill);
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 500;
		line-height: 1.5;
		white-space: nowrap;
	}

	.white {
		--chip-bg: var(--white);
	}

	.pink {
		--chip-bg: var(--pink);
	}

	.yellow {
		--chip-bg: var(--yellow);
	}

	.blue {
		--chip-bg: var(--blue);
	}

	.teal {
		--chip-bg: var(--teal);
	}

	.orange {
		--chip-bg: var(--orange);
	}
</style>
