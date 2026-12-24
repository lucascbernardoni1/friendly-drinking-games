// Prévia de cada jogo na home. Só a home importa este arquivo: as páginas de jogo não carregam prévias.
// O tipo exige uma entrada por jogo do registro, então um jogo sem prévia quebra o `npm run check`.
import type { Component } from 'svelte';
import type { PreviewProps } from '#lib/types.ts';
import type { GameId } from './index.ts';
import CaoPreview from './cao/Preview.svelte';
import ChutometroPreview from './chutometro/Preview.svelte';
import DiferentaoPreview from './diferentao/Preview.svelte';
import ImpostorPreview from './impostor/Preview.svelte';
import MeiaPalavraPreview from './meia-palavra/Preview.svelte';
import PaletaPreview from './paleta/Preview.svelte';
import QuemDaRodaPreview from './quem-da-roda/Preview.svelte';
import QuizPreview from './quiz/Preview.svelte';
import RelampagoPreview from './relampago/Preview.svelte';
import SePassouPreview from './se-passou/Preview.svelte';
import SintoniaPreview from './sintonia/Preview.svelte';
import TarjaPretaPreview from './tarja-preta/Preview.svelte';
import VaiNaOndaPreview from './vai-na-onda/Preview.svelte';

export const previews: Record<GameId, Component<PreviewProps>> = {
	quiz: QuizPreview,
	'se-passou': SePassouPreview,
	impostor: ImpostorPreview,
	paleta: PaletaPreview,
	chutometro: ChutometroPreview,
	sintonia: SintoniaPreview,
	cao: CaoPreview,
	'meia-palavra': MeiaPalavraPreview,
	'quem-da-roda': QuemDaRodaPreview,
	relampago: RelampagoPreview,
	'vai-na-onda': VaiNaOndaPreview,
	'tarja-preta': TarjaPretaPreview,
	diferentao: DiferentaoPreview
};
