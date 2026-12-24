<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import { MAX_WORD_LENGTH, cleanCustomPair, sameWord } from './deal.ts';
	import type { OrientedPair } from './types.ts';

	interface Props {
		/** O impostor sabe que é o impostor: só a palavra da galera. */
		single: boolean;
		/** Só chamado com um par válido (cleanCustomPair). */
		onsubmit: (pair: OrientedPair) => void;
	}

	let { single, onsubmit }: Props = $props();

	let realDraft = $state('');
	let fakeDraft = $state('');
	const draftsFilled = $derived(realDraft.trim() !== '' && (single || fakeDraft.trim() !== ''));
	const draftsSame = $derived(!single && draftsFilled && sameWord(realDraft, fakeDraft));

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const pair = cleanCustomPair(realDraft, single ? null : fakeDraft);
		if (pair) onsubmit(pair);
	}
</script>

<form class="actions" onsubmit={submit}>
	<label class="field">
		<span class="label">Palavra da galera</span>
		<input type="text" bind:value={realDraft} maxlength={MAX_WORD_LENGTH} autocomplete="off" />
	</label>
	{#if !single}
		<label class="field">
			<span class="label">Palavra do impostor</span>
			<input type="text" bind:value={fakeDraft} maxlength={MAX_WORD_LENGTH} autocomplete="off" />
		</label>
	{/if}
	{#if draftsSame}
		<p class="soft" role="status">As duas palavras estão iguais.</p>
	{/if}
	<Button block type="submit" disabled={!draftsFilled || draftsSame}>Continuar</Button>
</form>

<style>
	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	/* Texto secundário sobre o fundo da página. */
	.soft {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}

	.field {
		display: grid;
		gap: var(--space-2);
	}

	.field input {
		min-width: 0;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
	}

	.field input:focus-visible {
		outline: 3px solid var(--blue);
		outline-offset: 3px;
	}
</style>
