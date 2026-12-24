<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import type { DiferentaoGroupView } from './types.ts';

	// Revelação: respostas únicas, depois as repetidas e quem não respondeu. O anfitrião invalida o que fugiu do
	// tema, junta respostas que o app separou ("Juntar" numa, "Juntar aqui" na outra) e separa as que não são iguais.
	interface Props {
		groups: readonly DiferentaoGroupView[];
		silent: readonly { id: string; name: string }[];
		/** Id de quem vê. */
		me: string | null;
		/** Só para o anfitrião. */
		onjudge?: (group: string, valid: boolean) => void;
		onmerge?: (from: string, into: string) => void;
		onsplit?: (group: string) => void;
	}

	let { groups, silent, me, onjudge, onmerge, onsplit }: Props = $props();

	/** Resposta escolhida para juntar com outra; some sozinha se o grupo deixar de existir. */
	let pickedId = $state<string | null>(null);
	const picked = $derived(groups.find((g) => g.id === pickedId) ?? null);

	function look(group: DiferentaoGroupView): 'picked' | 'invalid' | 'unique' | 'repeated' {
		if (picked?.id === group.id) return 'picked';
		if (!group.valid) return 'invalid';
		return group.members.length === 1 ? 'unique' : 'repeated';
	}

	function statusText(group: DiferentaoGroupView): string {
		if (!group.valid) return 'Não valeu';
		return group.members.length === 1 ? 'Só essa pessoa' : `${group.members.length} iguais`;
	}

	function mergeInto(into: string) {
		if (picked && onmerge) onmerge(picked.id, into);
		pickedId = null;
	}
</script>

{#if picked}
	<p class="lead">Juntar “{picked.label}” com qual resposta?</p>
{/if}

<ol class="list">
	{#each groups as group (group.id)}
		<li class={['group', look(group)]}>
			<div class="top">
				<span class="status">{statusText(group)}</span>
				<span class="points">{group.points > 0 ? `+${group.points}` : '0'}<span class="visually-hidden"> na rodada</span></span>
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
			{#if picked}
				<div class="actions">
					{#if picked.id === group.id}
						<Chip>escolhida</Chip>
					{:else}
						<Button variant="white" aria-label={`Juntar com “${group.label}”`} onclick={() => mergeInto(group.id)}>
							Juntar aqui
						</Button>
					{/if}
				</div>
			{:else if onjudge}
				<div class="actions">
					{#if group.splittable && onsplit}
						<Button variant="white" aria-label={`Separar “${group.label}”`} onclick={() => onsplit(group.id)}>
							Separar
						</Button>
					{/if}
					{#if onmerge && groups.length > 1}
						<Button
							variant="white"
							aria-label={`Juntar “${group.label}” com outra resposta`}
							onclick={() => (pickedId = group.id)}
						>
							Juntar
						</Button>
					{/if}
					<Button
						variant="white"
						aria-label={`${group.valid ? 'Invalidar' : 'Aceitar'} “${group.label}”`}
						onclick={() => onjudge(group.id, !group.valid)}
					>
						{group.valid ? 'Invalidar' : 'Aceitar'}
					</Button>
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

	.unique {
		background: var(--teal);
	}

	.repeated {
		background: var(--orange);
	}

	/* Escolha antes de confirmar. */
	.picked {
		background: var(--yellow);
	}

	.invalid,
	.silent {
		background: var(--bg);
		box-shadow: none;
	}

	.invalid .label {
		color: var(--ink-soft);
		text-decoration: line-through;
		text-decoration-thickness: 3px;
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

	.status {
		padding: 0.125rem var(--space-3);
		background: var(--white);
		border: var(--border-thin);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
		font-weight: 500;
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
