<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import Button from '#lib/components/Button.svelte';
	import { currentConfirm, type ConfirmRequest } from '#lib/utils/confirm.svelte.ts';
	import { settleTaps } from '#lib/utils/motion.ts';

	// Desenha as perguntas do askConfirm(). Montado uma vez, no layout.
	const request = $derived(currentConfirm());

	// Saiu da página (ex.: voltar do navegador) com a pergunta aberta: vale como não.
	beforeNavigate(() => request?.settle(false));

	/** Abre com o foco em desistir: um Enter repetido não confirma sozinho. */
	function show(dialog: HTMLDialogElement) {
		dialog.showModal();
		dialog.querySelector<HTMLButtonElement>('button[value="cancel"]')?.focus();
	}

	/** Fecha se a pergunta deixou de valer (ex.: a rodada virou). */
	function closeWhenStale(asked: ConfirmRequest) {
		return (dialog: HTMLDialogElement) => {
			if (!asked.isCurrent()) dialog.close();
		};
	}

	function answer(asked: ConfirmRequest, value: string) {
		if (value === 'alternative') asked.settleAlternative();
		else asked.settle(value === 'accept');
	}

	/** Toque fora do dialog (no fundo escuro) fecha. Toque dentro, mesmo sem acertar um filho, não. */
	function closeOnBackdrop(event: MouseEvent & { currentTarget: HTMLDialogElement }) {
		const dialog = event.currentTarget;
		if (event.target !== dialog) return;
		const r = dialog.getBoundingClientRect();
		const inside =
			event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
		if (!inside) dialog.close();
	}
</script>

{#key request}
	{#if request}
		<!-- Cópia fixa: o close chega depois, quando a pergunta já pode ter sido trocada ou cancelada. -->
		{@const asked = request}
		<!-- Esc e o gesto de voltar fecham pelo próprio <dialog>; o clique só cobre o fundo. As teclas não
		     sobem: as provas do Relâmpago escutam espaço e Enter na janela. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<dialog
			class="confirm"
			role="alertdialog"
			aria-labelledby="confirm-title"
			aria-describedby={request.text ? 'confirm-text' : undefined}
			{@attach show}
			{@attach closeWhenStale(request)}
			onclose={(event) => answer(asked, event.currentTarget.returnValue)}
			onclick={closeOnBackdrop}
			onkeydown={(event) => event.stopPropagation()}
		>
			<form method="dialog" class="confirm-body" {@attach settleTaps}>
				<h2 id="confirm-title">{request.title}</h2>
				{#if request.text}<p id="confirm-text">{request.text}</p>{/if}
				<div class="actions">
					{#if request.alternative}
						<Button block type="submit" value="alternative">{request.alternative.label}</Button>
					{/if}
					<Button block variant={request.alternative ? 'white' : 'pink'} type="submit" value="accept">
						{request.accept}
					</Button>
					<Button block variant="white" type="submit" value="cancel">{request.cancel ?? 'Cancelar'}</Button>
				</div>
			</form>
		</dialog>
	{/if}
{/key}

<style>
	.confirm {
		width: min(100% - 2 * var(--space-4), 24rem);
		max-width: none;
		max-height: calc(100dvh - 2 * var(--space-4));
		margin: auto;
		padding: 0;
		overflow-y: auto;
		background: var(--white);
		border: var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow-lg);
		color: var(--ink);
	}

	.confirm::backdrop {
		background: color-mix(in srgb, var(--ink) 60%, transparent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.confirm {
			animation: confirm-in 200ms ease-out;
		}

		@keyframes confirm-in {
			from {
				opacity: 0;
				transform: translateY(16px);
			}
		}
	}

	.confirm-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-5);
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: var(--text-xl);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
</style>
