import type { SurfaceColor } from '#lib/types.ts';
import type { SePassouHistory } from './draw.ts';

/** Cores que uma categoria pode ter: as de Chip, menos branco e laranja (erro). */
export type SePassouCategoryColor = Exclude<SurfaceColor, 'white' | 'orange'>;

/** Categoria das perguntas, exibida como etiqueta colorida no card. */
export interface SePassouCategory {
	/** Identificador estável, kebab-case. */
	id: string;
	/** Nome exibido na etiqueta. */
	name: string;
	color: SePassouCategoryColor;
}

/** Formato de uma pergunta em data.json. */
export interface SePassouQuestion {
	/** Identificador estável, kebab-case. Fica salvo no navegador: nunca mude o id de uma pergunta publicada. */
	id: string;
	/** Id de uma categoria de `categories`. */
	category: string;
	question: string;
	/** A resposta certa. Pode ter casas decimais (ex.: 13.29). */
	answer: number;
	/** Unidade exibida junto da resposta: "gols", "km", "anos". Opcional. */
	unit?: string;
	/** Data em que a resposta foi conferida (ISO, "2026-11-30"), para respostas que mudam com o tempo. */
	asOf?: string;
}

/** Conteúdo do jogo já validado. */
export interface SePassouData {
	categories: SePassouCategory[];
	questions: SePassouQuestion[];
}

/** Formato de src/lib/games/se-passou/data.json como o import produz (cor ainda é string). */
export interface SePassouRawData {
	categories: (Omit<SePassouCategory, 'color'> & { color: string })[];
	questions: SePassouQuestion[];
}

export interface SePassouPlayer {
	name: string;
	lives: number;
	/** Rodada em que perdeu a última vida, ou null enquanto está vivo. */
	eliminatedRound: number | null;
}

/**
 * setup → question (resposta escondida) → revealed (escolher quem perde) → result → question … → end
 */
export type SePassouPhase = 'setup' | 'question' | 'revealed' | 'result' | 'end';

export interface SePassouSalaPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	lives: number;
	/** Rodada em que saiu (vidas zeradas ou desistência), ou null enquanto está vivo. */
	eliminatedRound: number | null;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** question (resposta escondida) → revealed (anfitrião escolhe quem perde) → result → question … → end */
export type SePassouSalaPhase = 'question' | 'revealed' | 'result' | 'end';

/** Estado da partida no servidor. Tem de ser JSON puro (sem undefined): é salvo no storage da sala. */
export interface SePassouSalaState {
	phase: SePassouSalaPhase;
	players: SePassouSalaPlayer[];
	round: number;
	/** Conta as perguntas mostradas (sobe ao pular e na próxima rodada). Toda ação traz o turn que viu. */
	turn: number;
	questionId: string;
	/** Quem tocou em "Se passou!" nesta pergunta; null com a resposta ainda escondida. */
	calledBy: string | null;
	/** Quem perdeu a vida; em 'result', null quer dizer que o anfitrião não tirou de ninguém. */
	loserId: string | null;
	history: SePassouHistory;
	/** O histórico de perguntas recomeçou nesta pergunta. */
	restarted: boolean;
}

/** `turn` é o da pergunta que estava na tela: toque atrasado, de pergunta que já passou, é recusado. */
export type SePassouSalaAction =
	/** Qualquer jogador vivo: revela a resposta para todo mundo. */
	| { type: 'call'; turn: number }
	/** Daqui para baixo, só o anfitrião. */
	| { type: 'skip'; turn: number }
	| { type: 'lose'; playerId: string; turn: number }
	/** Ninguém perde vida (ex.: toque sem querer). */
	| { type: 'spare'; turn: number }
	| { type: 'next'; turn: number };

/** O Se passou não tem escolhas de partida. */
export type SePassouSalaSettings = Record<string, never>;

export interface SePassouQuestionView {
	text: string;
	unit?: string;
	asOf?: string;
	categoryName: string;
	categoryColor: SePassouCategoryColor;
}

/** O que um celular vê da partida em sala. */
export interface SePassouSalaView {
	phase: SePassouSalaPhase;
	round: number;
	turn: number;
	question: SePassouQuestionView;
	/** null até alguém tocar em "Se passou!". */
	answer: number | null;
	calledBy: string | null;
	loserId: string | null;
	restarted: boolean;
	players: SePassouSalaPlayer[];
	/** Só para o anfitrião: histórico de perguntas a gravar no localStorage. */
	history?: SePassouHistory;
}
