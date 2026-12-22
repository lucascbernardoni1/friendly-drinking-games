<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import DossierCard from './DossierCard.svelte';
	import type { TarjaAttemptView } from './types.ts';

	interface Props {
		attempts: readonly TarjaAttemptView[];
		detectiveName: string;
		me: string | null;
		disabled?: boolean;
		/** Só para o anfitrião na revelação: alterna Aceitar/Recusar em tentativas com palpite. */
		onjudge?: (stage: 0 | 1, correct: boolean) => void;
	}

	let { attempts, detectiveName, me, disabled = false, onjudge }: Props = $props();

	const formatDelta = (n: number) => (n > 0 ? `+${n}` : String(n));
	const wordsLabel = (n: number) => `${n} ${n === 1 ? 'palavra' : 'palavras'}`;
</script>

<ol class="list">
	{#each attempts as attempt (attempt.stage)}
		{@const won = !attempt.superseded && attempt.correct}
		{@const overCut = !attempt.superseded && !attempt.correct}
		<li class={['attempt', { won, overCut, superseded: attempt.superseded }]}>
			<div class="head">
				<div class="tags">
					<Chip color={attempt.stage === 0 ? 'yellow' : 'blue'}>
						{attempt.stage === 0 ? '1ª tentativa' : '2ª chance'}
					</Chip>
					<Chip>{wordsLabel(attempt.visibleCount)}</Chip>
					{#if attempt.byTable}
						<Chip>{attempt.correct ? 'aceita' : 'recusada'} pela mesa</Chip>
					{/if}
					{#if attempt.superseded}
						<Chip>anulada</Chip>
					{:else if overCut}
						<Chip color="orange">Cortou demais!</Chip>
					{/if}
				</div>
			</div>

			<p class="who">
				Pista de <strong>{attempt.censorName}</strong>
				{#if attempt.censorId === me}<Chip color="blue">você</Chip>{/if}
			</p>

			<DossierCard tokens={attempt.tokens} highlight={won ? 'teal' : 'yellow'} compact />

			<div class="guess-box">
				<p class="guess">
					<span class="guess-label">Palpite de {detectiveName}:</span>
					{#if attempt.guess === null}
						<span class="soft">passou (não soube)</span>
					{:else}
						<strong>“{attempt.guess}”</strong>
					{/if}
				</p>

				{#if !attempt.superseded}
					<div class="deltas">
						<span class="delta">
							{attempt.censorName}: <strong>{formatDelta(attempt.censorDelta)}</strong>
						</span>
						{#if attempt.detectiveDelta !== 0}
							<span class="delta">
								{detectiveName}: <strong>{formatDelta(attempt.detectiveDelta)}</strong>
							</span>
						{/if}
					</div>
				{:else}
					<p class="soft">A 1ª tentativa foi aceita, então esta não soma nem tira pontos.</p>
				{/if}
			</div>

			{#if onjudge && attempt.guess !== null && !attempt.superseded}
				<div class="judge-row">
					<Button
						variant={attempt.correct ? 'white' : 'yellow'}
						{disabled}
						aria-label={`${attempt.correct ? 'Recusar' : 'Aceitar'} o palpite "${attempt.guess}"`}
						onclick={() => onjudge(attempt.stage, !attempt.correct)}
					>
						{attempt.correct ? 'Recusar palpite' : 'Aceitar palpite'}
					</Button>
				</div>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.attempt {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}

	.attempt.won {
		background: var(--teal);
	}

	.attempt.superseded {
		background: var(--bg);
		box-shadow: none;
	}

	.head,
	.tags,
	.deltas {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-weight: 500;
	}

	.guess-box {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.guess {
		overflow-wrap: anywhere;
	}

	.guess-label {
		font-weight: 500;
	}

	.delta {
		display: inline-block;
		padding: var(--space-1) var(--space-2);
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.soft {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.won .soft {
		color: var(--ink);
	}

	.judge-row {
		display: flex;
		justify-content: flex-end;
	}
</style>
