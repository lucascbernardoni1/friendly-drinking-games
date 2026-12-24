// Perguntas de sim ou não com a cara do site, no lugar do confirm() do navegador. Só no cliente.
// Quem desenha é o ConfirmDialog, montado uma vez no layout.

export interface ConfirmOptions {
	/** A pergunta ("Encerrar a partida agora?"). */
	title: string;
	/** O que acontece se a pessoa aceitar. */
	text?: string;
	/** Texto do botão que aceita: o verbo da ação ("Encerrar"). */
	accept: string;
	/** Texto do botão que desiste. */
	cancel?: string;
	/** Outra saída, em destaque acima das duas (ex.: "Trocar de jogo"). Escolher conta como não e chama `run`. */
	alternative?: { label: string; run: () => void };
	/**
	 * Situação em que a pergunta vale. Diferente do confirm() do navegador, a página segue viva por trás:
	 * se este valor mudar com o dialog aberto (ex.: a rodada virou), ele se fecha e a resposta é não.
	 */
	key?: () => unknown;
}

export interface ConfirmRequest extends ConfirmOptions {
	/** A situação ainda é a mesma de quando a pergunta foi feita. */
	isCurrent: () => boolean;
	settle: (accepted: boolean) => void;
	/** Escolheu a `alternative`. */
	settleAlternative: () => void;
}

let request = $state.raw<ConfirmRequest | null>(null);

export function currentConfirm(): ConfirmRequest | null {
	return request;
}

/** Pergunta e espera a resposta. Uma pergunta por vez: a nova cancela a que estava aberta. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
	request?.settle(false);
	const initial = options.key?.();
	return new Promise((resolve) => {
		const next: ConfirmRequest = {
			...options,
			isCurrent: () => options.key?.() === initial,
			settle: (accepted) => {
				if (request === next) request = null;
				resolve(accepted && next.isCurrent());
			},
			settleAlternative: () => {
				const current = next.isCurrent();
				next.settle(false);
				if (current) options.alternative?.run();
			}
		};
		request = next;
	});
}
