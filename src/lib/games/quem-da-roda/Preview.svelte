<script lang="ts">
	import type { PreviewProps } from '#lib/types.ts';
	import { createPreviewClock } from '#lib/utils/previewClock.svelte.ts';
	import { stateAt } from '#lib/utils/scene.ts';
	import { QUEM_DA_RODA_PREVIEW, quemDaRodaPreviewScript } from './preview.ts';

	// Prévia do Quem da roda? na home (decorativa). Parada, mostra a pergunta, a maioria em verde
	// e quem votou fora dela com "−1 vida" em laranja.
	let { playing }: PreviewProps = $props();

	const { prompt, tallies } = QUEM_DA_RODA_PREVIEW;

	const clock = createPreviewClock(() => playing);
	const scene = $derived(
		clock.running ? stateAt(quemDaRodaPreviewScript, clock.elapsed) : quemDaRodaPreviewScript.final
	);
</script>

<div
	class={['preview', { hidden: scene.hidden, tallies: scene.tallies, verdict: scene.verdict }]}
	aria-hidden="true"
>
	<p class="prompt">{prompt}</p>
	<div class="list">
		{#each tallies as tally, i (tally.target)}
			<div class={['card', tally.isMajority ? 'major' : 'minor']} style:--i={i}>
				<div class="head">
					<span class="target">{tally.target}</span>
					<span class="count">{tally.voters.length} {tally.voters.length === 1 ? 'voto' : 'votos'}</span>
				</div>
				<div class="voters">
					{#each tally.voters as voter (voter)}
						<span class={['voter', { loser: !tally.isMajority }]}>{voter}</span>
					{/each}
					{#if !tally.isMajority}
						<span class="badge">−1 vida</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</div>

<style>
	/* Medidas em em: a cena acompanha o tamanho da telinha. */
	.preview {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.4em;
		width: 100%;
		height: 100%;
		transition: opacity 280ms;
	}

	.hidden {
		opacity: 0;
	}

	.prompt {
		font-size: 0.84em;
		font-weight: 700;
		line-height: 1.2;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: 0.25em;
		padding: 0.3em 0.5em;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		opacity: 0;
		scale: 0.92;
		transition:
			opacity 200ms calc(var(--i) * 90ms),
			scale 320ms var(--ease-spring) calc(var(--i) * 90ms),
			background-color 200ms;
	}

	.tallies .card {
		opacity: 1;
		scale: 1;
	}

	.verdict .major {
		background: var(--teal);
	}

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.3em;
		font-size: 0.78em;
		font-weight: 700;
		line-height: 1.1;
	}

	.count {
		font-size: 0.88em;
		white-space: nowrap;
	}

	.voters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.22em;
	}

	.voter {
		padding: 0.04em 0.38em;
		background: var(--white);
		border: 1.5px solid var(--ink);
		border-radius: var(--radius-pill);
		font-size: 0.66em;
		font-weight: 700;
		line-height: 1.25;
	}

	.verdict .voter.loser {
		background: var(--orange);
	}

	.badge {
		margin-left: auto;
		padding: 0.04em 0.42em;
		background: var(--orange);
		border: 1.5px solid var(--ink);
		border-radius: var(--radius-pill);
		font-size: 0.68em;
		font-weight: 700;
		line-height: 1.25;
		white-space: nowrap;
		scale: 0;
		opacity: 0;
		transform-origin: right center;
	}

	.verdict .badge {
		scale: 1;
		opacity: 1;
		transition:
			scale 320ms var(--ease-spring),
			opacity 180ms;
	}
</style>
