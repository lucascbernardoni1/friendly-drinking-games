<script lang="ts">
	// Uma escolha da partida em botões (rodadas, voltas, tempo). Só o anfitrião vê.
	interface Props {
		label: string;
		options: readonly { value: number; text: string }[];
		value: number;
		disabled?: boolean;
		onchange: (value: number) => void;
	}

	let { label, options, value, disabled = false, onchange }: Props = $props();

	const labelId = $props.id();
</script>

<div class="field">
	<p class="label" id={labelId}>{label}</p>
	<div
		class="options"
		style:--cols={options.length}
		role="radiogroup"
		aria-labelledby={labelId}
	>
		{#each options as option (option.value)}
			<button
				type="button"
				class={['option', { selected: option.value === value }]}
				role="radio"
				aria-checked={option.value === value}
				{disabled}
				onclick={() => onchange(option.value)}
			>
				{option.text}
			</button>
		{/each}
	</div>
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.label {
		font-size: var(--text-sm);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.options {
		display: grid;
		grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
		gap: var(--space-2);
	}

	.option {
		min-height: var(--tap-size);
		padding: var(--space-2) 0;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-sm);
		font-weight: 700;
		cursor: pointer;
		touch-action: manipulation;
	}

	.option.selected {
		background: var(--yellow);
	}

	.option:disabled {
		background: var(--bg);
		box-shadow: none;
		color: var(--ink-soft);
		cursor: not-allowed;
	}

	.option:active:not(:disabled) {
		box-shadow: none;
	}

	@media (prefers-reduced-motion: no-preference) {
		.option {
			transition:
				transform 120ms ease-out,
				box-shadow 120ms ease-out;
		}

		@media (hover: hover) {
			.option:hover:not(:disabled) {
				transform: translate(-1px, -1px);
				box-shadow: var(--shadow-md);
			}
		}

		.option:active:not(:disabled) {
			transform: translate(2px, 2px);
			box-shadow: none;
		}
	}
</style>
