<script lang="ts">
	import type { OrientedPair } from './types.ts';

	interface Props {
		pair: OrientedPair;
	}

	let { pair }: Props = $props();
</script>

<dl class="words">
	<div class="word-row">
		<dt class="label">Palavra da galera</dt>
		<dd class="word">{pair.real}</dd>
	</div>
	{#if pair.fake !== null}
		<div class="word-row">
			<dt class="label">Palavra do impostor</dt>
			<dd class="word">{pair.fake}</dd>
		</div>
	{/if}
</dl>

<style>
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

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.word {
		margin: 0;
		font-size: var(--text-xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}
</style>
