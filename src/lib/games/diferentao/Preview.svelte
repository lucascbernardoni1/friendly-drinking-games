<script lang="ts">
	import type { PreviewProps } from '#lib/types.ts';
	import { createPreviewClock } from '#lib/utils/previewClock.svelte.ts';
	import { stateAt } from '#lib/utils/scene.ts';
	import { DIFERENTAO_PREVIEW, diferentaoPreviewScript } from './preview.ts';

	// Prévia do Diferentão na home (decorativa). Parada, mostra o resultado: a resposta única em verde e a
	// repetida em laranja.
	let { playing }: PreviewProps = $props();

	const { prompt, answers, groups } = DIFERENTAO_PREVIEW;

	const clock = createPreviewClock(() => playing);
	const scene = $derived(
		clock.running ? stateAt(diferentaoPreviewScript, clock.elapsed) : diferentaoPreviewScript.final
	);
</script>

<div
	class={['preview', { hidden: scene.hidden, answered: scene.answered, grouped: scene.grouped }]}
	aria-hidden="true"
>
	<p class="prompt">{prompt}</p>
	<div class="layers">
		<div class="list answers">
			{#each answers as item (item.name)}
				<div class="row">
					<span class="name">{item.name}</span>
					<span class="text">{item.text}</span>
				</div>
			{/each}
		</div>
		<div class="list groups">
			{#each groups as group (group.label)}
				<div class={['row', group.unique ? 'unique' : 'repeated']}>
					<span class="text">{group.label}</span>
					<span class="tag">{group.tag}</span>
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	/* Medidas em em: a cena acompanha o tamanho da telinha. */
	.preview {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.45em;
		width: 100%;
		height: 100%;
		transition: opacity 280ms;
	}

	.hidden {
		opacity: 0;
	}

	.prompt {
		font-weight: 700;
		line-height: 1.2;
	}

	/* As respostas e os grupos ocupam o mesmo lugar: uns somem, os outros aparecem. */
	.layers {
		display: grid;
		align-items: end;
	}

	.list {
		display: flex;
		flex-direction: column;
		grid-area: 1 / 1;
		gap: 0.35em;
		transition: opacity 220ms;
	}

	.groups,
	.grouped .answers {
		opacity: 0;
	}

	.grouped .groups {
		opacity: 1;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.35em;
		padding: 0.3em 0.55em;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		font-size: 0.78em;
		font-weight: 700;
		line-height: 1.15;
	}

	.answers .row {
		opacity: 0;
		translate: 0 0.5em;
		transition:
			opacity 180ms,
			translate 320ms var(--ease-spring);
	}

	.answered .answers .row {
		opacity: 1;
		translate: 0 0;
	}

	.unique {
		background: var(--teal);
	}

	.repeated {
		background: var(--orange);
	}

	.name {
		flex-shrink: 0;
		font-weight: 500;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tag {
		flex-shrink: 0;
		padding: 0.05em 0.4em;
		background: var(--white);
		border: 1.5px solid var(--ink);
		border-radius: var(--radius-pill);
		font-size: 0.85em;
		white-space: nowrap;
	}
</style>
