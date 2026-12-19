// Prévia do Quem da roda? na home: aparece a pergunta, os votos abertos aparecem por pessoa apontada
// e quem votou fora da maioria leva o selo "−1 vida".
// Conteúdo fixo tirado do data.json (tests/previews/quem-da-roda.test.ts confere). Puro, roda no Node.
import { defineScript } from '#lib/utils/scene.ts';

export const QUEM_DA_RODA_PREVIEW = {
	promptId: 'so-uma-fecha-bar',
	prompt: "Quem da roda diz 'só vou tomar uma' e fecha o bar?",
	players: ['Ana', 'Bia', 'Caio', 'Dani'],
	votes: {
		Ana: 'Caio',
		Bia: 'Caio',
		Caio: 'Caio',
		Dani: 'Bia'
	},
	tallies: [
		{ target: 'Caio', voters: ['Ana', 'Bia', 'Caio'], isMajority: true },
		{ target: 'Bia', voters: ['Dani'], isMajority: false }
	],
	loser: 'Dani'
} as const;

export interface QuemDaRodaPreviewScene {
	/** Cartões de votos visíveis. */
	tallies: boolean;
	/** Destaque da maioria em verde e de quem perdeu vida em laranja. */
	verdict: boolean;
	/** Conteúdo apagado (troca de volta). */
	hidden: boolean;
}

const scene = (tallies: boolean, verdict: boolean, hidden: boolean): QuemDaRodaPreviewScene => ({
	tallies,
	verdict,
	hidden
});

export const quemDaRodaPreviewScript = defineScript<QuemDaRodaPreviewScene>({
	cycle: 5200,
	cues: [
		{ at: 0, state: scene(false, false, true) },
		{ at: 250, state: scene(false, false, false) },
		{ at: 950, state: scene(true, false, false) },
		{ at: 1900, state: scene(true, true, false) },
		{ at: 4800, state: scene(true, true, true) }
	],
	final: scene(true, true, false)
});
