<script lang="ts">
	import Chip from '#lib/components/Chip.svelte';
	import DossierCard from './DossierCard.svelte';
	import type { TarjaGalleryEntryView } from './types.ts';

	interface Props {
		entries: readonly TarjaGalleryEntryView[];
		me: string | null;
	}

	let { entries, me }: Props = $props();

	const titleId = $props.id();
	const wordsLabel = (n: number) => `${n} ${n === 1 ? 'palavra' : 'palavras'}`;
</script>

<section class="gallery" aria-labelledby={titleId}>
	<h3 id={titleId}>Todas as censuras da rodada</h3>
	<ol class="list">
		{#each entries as entry (entry.censorId)}
			<li class="item">
				<div class="meta">
					<span class="rank">{entry.rank}º</span>
					<span class="name">{entry.censorName}</span>
					{#if entry.censorId === me}<Chip color="blue">você</Chip>{/if}
					<Chip color={entry.selectedStage === 0 ? 'yellow' : entry.selectedStage === 1 ? 'blue' : 'white'}>
						{wordsLabel(entry.visibleCount)}
					</Chip>
					{#if entry.selectedStage === 0}<Chip color="yellow">foi 1ª</Chip>{/if}
					{#if entry.selectedStage === 1}<Chip color="blue">foi 2ª</Chip>{/if}
					{#if entry.auto}<Chip>no estouro</Chip>{/if}
				</div>
				<DossierCard tokens={entry.tokens} highlight="yellow" compact />
			</li>
		{/each}
	</ol>
</section>

<style>
	.gallery {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	h3 {
		font-size: var(--text-lg);
	}

	.list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.item {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.rank {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.name {
		font-weight: 700;
		overflow-wrap: anywhere;
	}
</style>
