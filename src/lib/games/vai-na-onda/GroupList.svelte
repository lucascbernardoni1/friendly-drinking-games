<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import icon from './icon.webp';
	import type { VaiNaOndaGroupView } from './types.ts';

	// Revelação: os grupos do maior para o menor e quem não respondeu. A anfitriã junta grupos que o app separou
	// ("Juntar" num, "Juntar aqui" no outro) e desfaz junções ("Separar").
	interface Props {
		groups: readonly VaiNaOndaGroupView[];
		silent: readonly { id: string; name: string }[];
		/** Id de quem vê. */
		me: string | null;
		/** Só para a anfitriã. */
		onmerge?: (from: string, into: string) => void;
		onsplit?: (group: string) => void;
	}

	let { groups, silent, me, onmerge, onsplit }: Props = $props();

	/** Grupo escolhido para juntar em outro; some sozinho se o grupo deixar de existir. */
	let pickedId = $state<string | null>(null);
	const picked = $derived(groups.find((g) => g.id === pickedId) ?? null);

	const pointsText = (group: VaiNaOndaGroupView) => (group.points > 0 ? `+${group.points} cada` : '0');

	function sizeText(group: VaiNaOndaGroupView): string {
		if (group.wave) return 'A onda';
		return group.members.length === 1 ? 'ninguém igual' : `${group.members.length} pessoas`;
	}

	function mergeInto(into: string) {
		if (picked && onmerge) onmerge(picked.id, into);
		pickedId = null;
	}
</script>

{#if picked}
	<p class="lead">Juntar “{picked.label}” com qual grupo?</p>
{/if}

<ol class="list">
	{#each groups as group (group.id)}
		{@const isPicked = picked?.id === group.id}
		<li class={['group', { wave: group.wave && !picked, picked: isPicked }]}>
			<div class="top">
				<span class={['size', { alone: group.members.length === 1 && !isPicked }]}>
					{#if group.wave}<img class="wave-icon" src={icon} alt="" />{/if}
					{sizeText(group)}
				</span>
				<span class="points">{pointsText(group)}<span class="visually-hidden"> pra cada um</span></span>
			</div>
			<p class="label">{group.label}</p>
			<div class="names">
				{#each group.members as member (member.id)}
					<Chip color={member.id === me ? 'blue' : 'white'}>
						{member.name}{member.id === me ? ' (você)' : ''}
					</Chip>
				{/each}
			</div>
			{#if group.texts.length > 1}
				<p class="texts">Escreveram: {group.texts.join(', ')}</p>
			{/if}
			{#if onmerge && groups.length > 1}
				<div class="actions">
					{#if group.joined && !picked}<Chip>juntado pela mesa</Chip>{/if}
					{#if isPicked}
						<Chip>escolhido</Chip>
					{:else if picked}
						<Button variant="white" onclick={() => mergeInto(group.id)}>Juntar aqui</Button>
					{:else}
						{#if group.joined && onsplit}
							<Button variant="white" onclick={() => onsplit(group.id)}>Separar</Button>
						{/if}
						<Button
							variant="white"
							aria-label={`Juntar “${group.label}” com outro grupo`}
							onclick={() => (pickedId = group.id)}
						>
							Juntar
						</Button>
					{/if}
				</div>
			{:else if group.joined}
				<div class="actions">
					<Chip>juntado pela mesa</Chip>
					{#if onsplit}<Button variant="white" onclick={() => onsplit(group.id)}>Separar</Button>{/if}
				</div>
			{/if}
		</li>
	{/each}
	{#each silent as person (person.id)}
		<li class="group silent">
			<div class="names">
				<Chip color={person.id === me ? 'blue' : 'white'}>{person.name}{person.id === me ? ' (você)' : ''}</Chip>
			</div>
			<p class="soft">não respondeu</p>
		</li>
	{/each}
</ol>

{#if picked}
	<Button block variant="white" onclick={() => (pickedId = null)}>Cancelar</Button>
{/if}

<style>
	.lead {
		font-size: var(--text-lg);
		font-weight: 500;
	}

	.list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}

	/* A onda e o grupo escolhido para juntar ficam amarelos (destaque e escolha antes de confirmar). */
	.wave,
	.picked {
		background: var(--yellow);
	}

	.silent {
		background: var(--bg);
		box-shadow: none;
	}

	.top,
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.actions {
		justify-content: flex-end;
	}

	.size {
		padding: 0.125rem var(--space-3);
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.wave-icon {
		width: 1.25em;
		height: 1.25em;
		vertical-align: middle;
	}

	.size.alone {
		background: var(--orange);
	}

	.points {
		margin-left: auto;
		font-weight: 700;
	}

	.label {
		font-size: var(--text-xl);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.names {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.texts {
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	.soft {
		color: var(--ink-soft);
		font-size: var(--text-sm);
	}
</style>
