<script lang="ts">
	import { untrack } from 'svelte';
	import { MAX_NAME_LENGTH } from '#lib/players.svelte.ts';
	import { listItem } from '#lib/utils/motion.ts';
	import Button from './Button.svelte';
	import Chip from './Chip.svelte';

	interface Props {
		minPlayers: number;
		maxPlayers: number;
		/** Nomes já preenchidos ao abrir (ex.: ao trocar jogadores depois de uma partida). */
		initialNames?: readonly string[];
		startLabel?: string;
		onstart: (names: string[]) => void;
	}

	let {
		minPlayers,
		maxPlayers,
		initialNames = [],
		startLabel = 'Bora',
		onstart
	}: Props = $props();

	// Valor inicial apenas: depois disso a lista é estado local do componente.
	let names = $state(untrack(() => [...initialNames]));
	let draft = $state('');
	let input: HTMLInputElement | undefined = $state();

	const trimmed = $derived(draft.trim());
	const isDuplicate = $derived(
		trimmed !== '' && names.some((n) => n.toLocaleLowerCase() === trimmed.toLocaleLowerCase())
	);
	const isFull = $derived(names.length >= maxPlayers);
	const canAdd = $derived(trimmed !== '' && !isDuplicate && !isFull);
	const missing = $derived(Math.max(0, minPlayers - names.length));
	/** Gente a mais (a lista global pode ter vindo de um jogo com máximo maior). */
	const over = $derived(Math.max(0, names.length - maxPlayers));

	const hint = $derived.by(() => {
		if (isDuplicate) return 'Esse nome já tá na lista.';
		if (over > 0) {
			return over === 1
				? 'Lotou: tira 1 pessoa pra começar.'
				: `Lotou: tira ${over} pessoas pra começar.`;
		}
		if (isFull) return `Lotou: no máximo ${maxPlayers} pessoas.`;
		if (missing > 0) return missing === 1 ? 'Falta mais 1 pessoa.' : `Faltam mais ${missing} pessoas.`;
		return `${names.length} de até ${maxPlayers}. Já dá pra começar.`;
	});

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!canAdd) return;
		names.push(trimmed);
		draft = '';
		input?.focus();
	}

	function remove(name: string) {
		names = names.filter((n) => n !== name);
	}
</script>

<section class="setup">
	<div class="intro">
		<h2>Quem vai?</h2>
		<Chip>{minPlayers}–{maxPlayers} pessoas</Chip>
	</div>

	<form class="add" onsubmit={add}>
		<label class="visually-hidden" for="player-name">Nome de quem vai jogar</label>
		<input
			id="player-name"
			bind:this={input}
			bind:value={draft}
			type="text"
			placeholder="Nome de alguém"
			maxlength={MAX_NAME_LENGTH}
			autocomplete="off"
			autocapitalize="words"
			enterkeyhint="done"
			disabled={isFull}
			aria-describedby="player-hint"
		/>
		<Button type="submit" variant="white" disabled={!canAdd} aria-label="Adicionar à lista">
			Adicionar
		</Button>
	</form>

	<p id="player-hint" class="hint" aria-live="polite">
		{#if isDuplicate || over > 0}
			<Chip color="orange">{hint}</Chip>
		{:else}
			{hint}
		{/if}
	</p>

	{#if names.length > 0}
		<ol class="players">
			{#each names as name, index (name)}
				<li transition:listItem>
					<span class="position">{index + 1}</span>
					<span class="name">{name}</span>
					<button
						type="button"
						class="remove"
						onclick={() => remove(name)}
						aria-label={`Tirar ${name}`}>✕</button
					>
				</li>
			{/each}
		</ol>
	{/if}

	<div class="actions">
		<Button block disabled={missing > 0 || over > 0} onclick={() => onstart([...names])}>
			{startLabel}
		</Button>
	</div>
</section>

<style>
	.setup {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h2 {
		font-size: var(--text-2xl);
	}

	.hint {
		min-height: 1.75rem;
		color: var(--ink-soft);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.add {
		display: flex;
		gap: var(--space-2);
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		color: var(--ink);
		font-size: var(--text-base);
	}

	input:focus-visible {
		outline: 3px solid var(--blue);
		outline-offset: 3px;
	}

	input::placeholder {
		color: var(--ink-soft);
		opacity: 1;
	}

	input:disabled {
		background: var(--bg);
		cursor: not-allowed;
	}

	.players {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Linha: [posição | nome | ✕], com o botão de remover ocupando a altura toda. */
	.players li {
		display: flex;
		align-items: stretch;
		min-height: var(--tap-size);
		overflow: hidden;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
	}

	.position {
		display: grid;
		place-items: center;
		width: var(--tap-size);
		flex-shrink: 0;
		background: var(--yellow);
		border-right: var(--border);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.name {
		flex: 1;
		align-self: center;
		min-width: 0;
		padding: 0 var(--space-3);
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove {
		display: grid;
		place-items: center;
		width: var(--tap-size);
		flex-shrink: 0;
		padding: 0;
		background: var(--white);
		border: none;
		border-left: var(--border);
		color: var(--ink);
		font-size: var(--text-base);
		font-weight: 700;
		cursor: pointer;
		touch-action: manipulation;
	}

	@media (hover: hover) {
		.remove:hover {
			background: var(--orange);
		}
	}

	.remove:active {
		background: var(--orange);
	}

	/* O <li> corta o que passa da borda (overflow), então o foco fica dentro do botão. */
	.remove:focus-visible {
		outline-offset: -6px;
	}

	.actions {
		margin-top: var(--space-2);
	}
</style>
