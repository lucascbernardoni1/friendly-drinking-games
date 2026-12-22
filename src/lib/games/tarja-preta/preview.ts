// Prévia do Tarja preta na home: uma pista real do data.json vai levando tarjas pretas até sobrarem
// só duas palavras, e o Detetive acerta o palpite levando o bônus de risco. Puro, roda no Node.
import { defineScript } from '#lib/utils/scene.ts';

export const TARJA_PRETA_PREVIEW = {
	itemId: 'chaves',
	answer: 'Chaves',
	/** Subconjunto curto da pista real que cabe na telinha da home. */
	words: [
		{ text: 'Garoto', redacted: true },
		{ text: 'mora', redacted: true },
		{ text: 'num', redacted: true },
		{ text: 'barril', redacted: false },
		{ text: 'numa', redacted: true },
		{ text: 'vila', redacted: true },
		{ text: 'e', redacted: true },
		{ text: 'sonha', redacted: true },
		{ text: 'com', redacted: true },
		{ text: 'presunto', redacted: false }
	],
	tag: '+4'
} as const;

export interface TarjaPretaPreviewScene {
	/** Quantas etapas de tarja preta já foram aplicadas (0 = aberto, 1 = metade, 2 = quase tudo tarjado). */
	redactedStep: 0 | 1 | 2;
	/** Palpite certo do Detetive à mostra com o bônus. */
	solved: boolean;
	/** Apagado na troca de ciclo. */
	hidden: boolean;
}

const scene = (
	redactedStep: 0 | 1 | 2,
	solved: boolean,
	hidden: boolean
): TarjaPretaPreviewScene => ({
	redactedStep,
	solved,
	hidden
});

export const tarjaPretaPreviewScript = defineScript<TarjaPretaPreviewScene>({
	cycle: 5400,
	cues: [
		{ at: 0, state: scene(0, false, true) },
		{ at: 250, state: scene(0, false, false) },
		{ at: 1000, state: scene(1, false, false) },
		{ at: 1800, state: scene(2, false, false) },
		{ at: 2700, state: scene(2, true, false) },
		{ at: 5000, state: scene(2, true, true) }
	],
	final: scene(2, true, false)
});
