import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface SintoniaCategory {
	id: string;
	name: string;
	theme: CategoryTheme;
}

export interface SintoniaSpectrum {
	id: string;
	category: string;
	left: string;
	right: string;
}

export interface SintoniaData {
	categories: SintoniaCategory[];
	spectra: SintoniaSpectrum[];
}

/** Forma que o TypeScript infere do JSON (strings abertas em vez de uniões). */
export interface SintoniaRawData {
	categories: { id: string; name: string; theme: string }[];
	spectra: SintoniaSpectrum[];
}

export interface SintoniaPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	score: number;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** guessing (guia vê o alvo e escreve a dica, resto chuta) → revealed (faixas e chutes) → guessing … → end */
export type SintoniaPhase = 'guessing' | 'revealed' | 'end';

export type GuessPoints = 0 | 2 | 3 | 4;

export interface SintoniaGuessEntry {
	id: string;
	name: string;
	/** Posição escolhida na barra (0–100); null se não chutou antes de revelar. */
	guess: number | null;
	/** Distância absoluta ao alvo; null se não chutou. */
	distance: number | null;
	points: GuessPoints;
}

export interface SintoniaRoundResult {
	target: number;
	guideId: string;
	guideName: string;
	guidePoints: number;
	/** A guia saiu da sala antes de revelar a rodada. */
	guideLeft: boolean;
	/** Chutadores da rodada, do mais perto pro mais longe; quem não chutou por último. */
	entries: SintoniaGuessEntry[];
}

export interface SintoniaSettings {
	/** Quantas vezes cada pessoa é a guia (1–3 voltas). */
	laps: number;
}

export interface SintoniaCarry {
	/** Ids de espectros já usados na sala (não repete entre partidas até zerar o baralho). */
	used: string[];
	/** Última categoria sorteada, para evitar repetir categoria seguida. */
	lastCategory: string | null;
}

/** Estado da partida no servidor. JSON puro (sem undefined): salvo no storage da sala. */
export interface SintoniaState {
	phase: SintoniaPhase;
	players: SintoniaPlayer[];
	laps: number;
	/** Rodada atual (começa em 1). */
	round: number;
	/** Total de rodadas previstas (encolhe se alguém sair antes da própria vez). */
	totalRounds: number;
	/** Sobe a cada espectro novo, troca ou revelação: ações atrasadas são recusadas. */
	turn: number;
	/** Id do jogador que é a guia nesta rodada. */
	guideId: string;
	/** Fila de ids das próximas guias até o fim da partida. */
	queue: string[];
	spectrumId: string;
	/** Alvo secreto (4–96). Nunca sai na visão de quem chuta antes de revelar. */
	target: number;
	/** Dica escrita pela guia (uma vez só). Enquanto é null, ninguém chuta e a guia ainda pode trocar o espectro. */
	clue: string | null;
	/** Chutes da rodada por id do lugar (inteiros 0–100). */
	guesses: Record<string, number>;
	result: SintoniaRoundResult | null;
	used: string[];
	lastCategory: string | null;
	/** O baralho de espectros recomeçou nesta rodada. */
	restarted: boolean;
}

export type SintoniaAction =
	| { type: 'clue'; text: string; turn: number }
	| { type: 'guess'; value: number; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'reveal'; turn: number }
	| { type: 'next'; turn: number };

export interface SintoniaSpectrumView {
	id: string;
	left: string;
	right: string;
	categoryName: string;
	categoryTheme: CategoryTheme;
}

export interface SintoniaPlayerView extends SintoniaPlayer {
	/** Já mandou chute nesta rodada (sempre false pra guia). */
	sent: boolean;
}

/** O que cada celular vê da partida (segredos filtrados pelo servidor). */
export interface SintoniaView {
	phase: SintoniaPhase;
	round: number;
	totalRounds: number;
	turn: number;
	guideId: string;
	spectrum: SintoniaSpectrumView;
	restarted: boolean;
	players: SintoniaPlayerView[];
	/** true se quem vê está na partida (e não só esperando a próxima). */
	isPlayer: boolean;
	/** true se quem vê é a guia desta rodada. */
	isGuide: boolean;
	/** Alvo da rodada: visível pra guia durante guessing, e pra todo mundo em revealed/end. */
	target: number | null;
	/** Dica da guia, pra todo mundo assim que ela manda (null antes disso e em end). */
	clue: string | null;
	/** Próprio chute enviado nesta rodada (null pra guia ou se ainda não mandou). */
	myGuess: number | null;
	/** A guia ainda pode trocar o espectro (não mandou a dica). */
	canSkip: boolean;
	/** Só em revealed (ou null em guessing/end). */
	result: SintoniaRoundResult | null;
}
