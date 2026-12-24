<script lang="ts">
	// Escolha de ligar e desligar, com a mesma cara dos cards de modo: ligada fica amarela.
	interface Props {
		checked: boolean;
		label: string;
		hint: string;
		onchange: (checked: boolean) => void;
	}

	let { checked, label, hint, onchange }: Props = $props();
</script>

<label class={['check', { checked }]}>
	<input
		class="visually-hidden"
		type="checkbox"
		{checked}
		onchange={(event) => onchange(event.currentTarget.checked)}
	/>
	<span class="box" aria-hidden="true">{checked ? '✓' : ''}</span>
	<span class="text">
		<span class="name">{label}</span>
		<span class="hint">{hint}</span>
	</span>
</label>

<style>
	.check {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-size);
		padding: var(--space-3) var(--space-4);
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		cursor: pointer;
		touch-action: manipulation;
	}

	.check.checked {
		background: var(--yellow);
	}

	.check:has(input:focus-visible) {
		outline: 3px solid var(--ink);
		outline-offset: 3px;
	}

	.box {
		display: grid;
		flex-shrink: 0;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius-sm);
		font-weight: 700;
		line-height: 1;
	}

	.text {
		display: flex;
		flex-direction: column;
	}

	.name {
		font-size: var(--text-lg);
		font-weight: 700;
		line-height: 1.2;
	}

	.hint {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.check {
			transition:
				transform 150ms ease-out,
				box-shadow 150ms ease-out;
		}

		.check:hover {
			transform: translate(-1px, -1px);
			box-shadow: var(--shadow-md);
		}
	}
</style>
