// Prévia do Diferentão na home: o tema, três respostas e o resultado. "gin" é a única (+1) e as duas "tequila" se
// juntam e ficam sem ponto. Conteúdo fixo, tirado do data.json (tests/previews/diferentao.test.ts confere, inclusive
// pelo agrupamento do jogo). Puro, roda no Node.
import { defineScript } from '#lib/utils/scene.ts';

export const DIFERENTAO_PREVIEW = {
	promptId: 'bebida-alcoolica',
	categoryName: 'Comida e bebida',
	prompt: 'Uma bebida alcoólica',
	answers: [
		{ name: 'Bia', text: 'tequila' },
		{ name: 'Rui', text: 'Tequila' },
		{ name: 'Tati', text: 'gin' }
	],
	groups: [
		{ label: 'gin', tag: '+1', unique: true },
		{ label: 'tequila', tag: 'repetiu', unique: false }
	]
} as const;

export interface DiferentaoPreviewScene {
	/** Respostas na tela. */
	answered: boolean;
	/** Respostas trocadas pelos grupos: a única em verde, a repetida em laranja. */
	grouped: boolean;
	/** Conteúdo apagado (troca de volta). */
	hidden: boolean;
}

const scene = (answered: boolean, grouped: boolean, hidden: boolean): DiferentaoPreviewScene => ({
	answered,
	grouped,
	hidden
});

export const diferentaoPreviewScript = defineScript<DiferentaoPreviewScene>({
	cycle: 5200,
	cues: [
		{ at: 0, state: scene(false, false, true) },
		{ at: 250, state: scene(false, false, false) },
		{ at: 1000, state: scene(true, false, false) },
		{ at: 2200, state: scene(true, true, false) },
		{ at: 4800, state: scene(true, true, true) }
	],
	final: scene(true, true, false)
});
