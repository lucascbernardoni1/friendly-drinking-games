<script lang="ts">
	import type { Snippet } from 'svelte';
	import { BACKGROUNDS, backgroundImage } from '#lib/categorias/fundos.ts';
	import type { CategoryTheme } from '#lib/categorias/temas.ts';
	import type { SurfaceColor } from '#lib/types.ts';
	import Chip from './Chip.svelte';

	interface Props {
		theme: CategoryTheme;
		/** Nome da categoria, na etiqueta. */
		name: string;
		/** Cor da caixa do conteúdo (ex.: 'teal' na resposta certa). */
		color?: SurfaceColor;
		/** Sem a caixa: para conteúdo que já tem borda e fundo próprios. */
		bare?: boolean;
		/** Outras etiquetas, ao lado da categoria. */
		chips?: Snippet;
		children: Snippet;
	}

	let { theme, name, color = 'white', bare = false, chips, children }: Props = $props();
</script>

<!-- Card de pergunta com a cara da categoria: cor e desenhos no fundo, texto numa caixa lisa por cima. -->
<div
	class="category-card"
	style:background-color={`var(--${BACKGROUNDS[theme].color})`}
	style:background-image={backgroundImage(theme)}
>
	<div class="chips">
		<Chip>{name}</Chip>
		{@render chips?.()}
	</div>
	{#if bare}
		{@render children()}
	{:else}
		<div class="box" style:background-color={`var(--${color})`}>{@render children()}</div>
	{/if}
</div>

<style>
	.category-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		padding: var(--space-3);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		color: var(--ink);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.box {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		padding: var(--space-4);
		border: var(--border);
		border-radius: var(--radius);
	}

	@media (min-width: 30rem) {
		.category-card {
			padding: var(--space-4);
		}
	}
</style>
