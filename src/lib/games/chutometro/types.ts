import type { SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface ChutometroPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	lives: number;
	/** Rodada em que saiu (vidas zeradas ou desistência), ou null enquanto está vivo. */
	eliminatedRound: number | null;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** guessing (chutes em segredo) → revealed (régua) → guessing … → end */
export type ChutometroPhase = 'guessing' | 'revealed' | 'end';

export interface RoundEntry {
	id: string;
	name: string;
	/** null: não chutou a tempo. */
	guess: number | null;
	/** Diferença absoluta para a resposta; null se não chutou. */
	distance: number | null;
	lostLife: boolean;
}

export interface RoundResult {
	answer: number;
	/** Vivos da rodada, do mais perto para o mais longe; quem não chutou por último. */
	entries: RoundEntry[];
	losers: string[];
}

/** Estado da partida no servidor. Tem de ser JSON puro (sem undefined): é salvo no storage da sala. */
export interface ChutometroState {
	phase: ChutometroPhase;
	players: ChutometroPlayer[];
	round: number;
	/** Conta as perguntas mostradas (sobe ao pular e na próxima rodada). Toda ação traz o turn que viu. */
	turn: number;
	questionId: string;
	/** Chutes da rodada por id do lugar. Nunca sai na visão de outra pessoa antes de revelar. */
	guesses: Record<string, number>;
	result: RoundResult | null;
	history: SePassouHistory;
	/** O histórico de perguntas recomeçou nesta pergunta. */
	restarted: boolean;
}

/**
 * `turn` é o da pergunta que estava na tela: ação de pergunta que já passou (ex.: chute que ficou na
 * fila enquanto o celular estava sem conexão) é recusada.
 */
export type ChutometroAction =
	| { type: 'guess'; value: number; turn: number }
	| { type: 'reveal'; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

/** O Chutômetro não tem escolhas de partida (a vaga existe para outros jogos). */
export type ChutometroSettings = Record<string, never>;

export interface ChutometroQuestionView {
	text: string;
	unit?: string;
	asOf?: string;
	categoryName: string;
	categoryTheme: CategoryTheme;
}

/** O que um celular vê da partida. */
export interface ChutometroView {
	phase: ChutometroPhase;
	round: number;
	turn: number;
	question: ChutometroQuestionView;
	restarted: boolean;
	players: (ChutometroPlayer & { sent: boolean })[];
	/** true se quem vê está na partida (e não só esperando a próxima). */
	isPlayer: boolean;
	myGuess: number | null;
	/** Só em 'revealed' e 'end'. */
	result: RoundResult | null;
	/** Só para o anfitrião: histórico de perguntas a gravar no localStorage. */
	history?: SePassouHistory;
}
