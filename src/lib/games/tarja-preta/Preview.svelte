<script lang="ts">
	import type { PreviewProps } from '#lib/types.ts';
	import { createPreviewClock } from '#lib/utils/previewClock.svelte.ts';
	import { stateAt } from '#lib/utils/scene.ts';
	import { TARJA_PRETA_PREVIEW, tarjaPretaPreviewScript } from './preview.ts';

	// Prévia do Tarja preta na home (decorativa). Parada, mostra a pista quase toda coberta
	// por barras pretas com duas palavras visíveis e o palpite certo em verde com +4.
	let { playing }: PreviewProps = $props();

	const { words, answer, tag } = TARJA_PRETA_PREVIEW;

	const clock = createPreviewClock(() => playing);
	const scene = $derived(
		clock.running ? stateAt(tarjaPretaPreviewScript, clock.elapsed) : tarjaPretaPreviewScript.final
	);

	function isBar(index: number, redacted: boolean): boolean {
		if (!redacted) return false;
		if (scene.redactedStep === 0) return false;
		if (scene.redactedStep === 1) return index % 2 === 0;
		return true;
	}
</script>

<div class={['preview', { hidden: scene.hidden, solved: scene.solved }]} aria-hidden="true">
	<div class="paper">
		{#each words as word, index (word.text + index)}
			{@const bar = isBar(index, word.redacted)}
			<span class={['token', { bar, kept: !word.redacted && scene.redactedStep === 2 }]}>
				<span class="label">{word.text}</span>
			</span>
		{/each}
	</div>
	<div class="guess">
		<span class="answer">“{answer}”</span>
		<span class="tag">{tag}</span>
	</div>
</div>

<style>
	/* Medidas em em: a cena acompanha o tamanho da telinha da home. */
	.preview {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.45em;
		width: 100%;
		height: 100%;
	}

	.hidden {
		opacity: 0;
	}

	.paper {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25em;
		padding: 0.45em;
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		font-size: 0.72em;
		font-weight: 700;
		line-height: 1.2;
	}

	.token {
		display: inline-block;
		padding: 0.08em 0.28em;
		background: var(--bg);
		border: 1.5px solid transparent;
		border-radius: var(--radius-sm);
	}

	.token.bar {
		background: var(--ink);
	}

	.token.bar .label {
		visibility: hidden;
	}

	.token.kept {
		background: var(--yellow);
		border-color: var(--ink);
	}

	.guess {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.35em;
		padding: 0.35em 0.55em;
		background: var(--teal);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow-sm);
		font-size: 0.78em;
		font-weight: 700;
		opacity: 0;
		translate: 0 0.5em;
	}

	.solved .guess {
		opacity: 1;
		translate: 0 0;
	}

	.tag {
		flex-shrink: 0;
		padding: 0.05em 0.45em;
		background: var(--yellow);
		border: 1.5px solid var(--ink);
		border-radius: var(--radius-pill);
		font-size: 0.85em;
		scale: 0;
		opacity: 0;
		transform-origin: right center;
	}

	.solved .tag {
		scale: 1;
		opacity: 1;
	}

	@media (prefers-reduced-motion: no-preference) {
		.preview {
			transition: opacity 280ms;
		}

		.token {
			transition:
				background-color 180ms,
				border-color 180ms;
		}

		.guess {
			transition:
				opacity 180ms,
				translate 320ms var(--ease-spring);
		}

		.solved .tag {
			transition:
				scale 320ms var(--ease-spring),
				opacity 180ms;
		}
	}
</style>
