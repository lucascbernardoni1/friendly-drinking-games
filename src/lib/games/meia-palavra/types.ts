import type { SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface MeiaPalavraCategory {
	id: string;
	name: string;
	theme: CategoryTheme;
}

export interface MeiaPalavraPhrase {
	/** Identificador estável, kebab-case. Fica salvo no navegador: nunca mude o id de uma frase publicada. */
	id: string;
	category: string;
	/** O começo que aparece na tela. Corte cedo: a resposta tem de ser um pedaço de verdade. */
	start: string;
	answer: string;
	/** Outras respostas certas que a comparação aproximada não pegaria sozinha. */
	accept?: string[];
	/** De onde vem (filme, música, autor). Só aparece na revelação. */
	source?: string;
}

export interface MeiaPalavraData {
	categories: MeiaPalavraCategory[];
	phrases: MeiaPalavraPhrase[];
}

/** Forma que o TypeScript infere do JSON (cor ainda é string). */
export interface MeiaPalavraRawData {
	categories: { id: string; name: string; theme: string }[];
	phrases: MeiaPalavraPhrase[];
}

/** Resposta enviada. O estado guarda na ordem de chegada. */
export interface MeiaPalavraAnswer {
	/** Id do lugar na sala. */
	id: string;
	text: string;
	/** Chegou antes do prazo e foi a pessoa que enviou: concorre ao extra de primeiro. */
	onTime: boolean;
	/** O app aceitou. */
	matched: boolean;
	/** Vale agora: começa igual a `matched`, e o anfitrião pode mudar. */
	correct: boolean;
}

export interface MeiaPalavraPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	/** Pontos das rodadas que já passaram (a que está na revelação entra ao passar). */
	score: number;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** writing (todo mundo escreve) → revealed (respostas e pontos) → writing … → end */
export type MeiaPalavraPhase = 'writing' | 'revealed' | 'end';

export interface MeiaPalavraSettings {
	rounds: number;
	/** Segundos para escrever. */
	seconds: number;
}

/** Estado da partida no servidor. Tem de ser JSON puro (sem undefined): é salvo no storage da sala. */
export interface MeiaPalavraState {
	phase: MeiaPalavraPhase;
	players: MeiaPalavraPlayer[];
	round: number;
	totalRounds: number;
	answerMs: number;
	/** Conta as frases mostradas (sobe ao pular e na próxima rodada). Toda ação traz o turn que viu. */
	turn: number;
	phraseId: string;
	/** Horas do servidor: começo da partida, frase na tela e revelação (null fora dela). */
	startedAt: number;
	openedAt: number;
	revealedAt: number | null;
	/** Respostas da rodada, na ordem de chegada. Nunca saem na visão de outra pessoa antes de revelar. */
	answers: MeiaPalavraAnswer[];
	history: SePassouHistory;
	/** O histórico de frases recomeçou nesta frase. */
	restarted: boolean;
}

/** `turn` é o da frase que estava na tela: ação de frase que já passou é recusada. */
export type MeiaPalavraAction =
	/** `auto`: o celular mandou sozinho no fim do tempo (não concorre ao extra). */
	| { type: 'answer'; text: string; auto: boolean; turn: number }
	/** Aviso automático: o tempo acabou, ou todos os que restam enviaram. */
	| { type: 'close'; turn: number }
	/** O anfitrião decide se a resposta de alguém vale. */
	| { type: 'judge'; playerId: string; correct: boolean; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

/** Linha da revelação. */
export interface MeiaPalavraEntryView {
	id: string;
	name: string;
	/** null: não respondeu. */
	text: string | null;
	correct: boolean;
	/** O anfitrião mudou a decisão do app. */
	byTable: boolean;
	/** Levou o extra de primeiro a acertar. */
	first: boolean;
	points: number;
	/** Placar já com esta rodada. */
	total: number;
}

/** O que um celular vê da partida. */
export interface MeiaPalavraView {
	phase: MeiaPalavraPhase;
	round: number;
	totalRounds: number;
	turn: number;
	startedAt: number;
	openedAt: number;
	answerMs: number;
	revealedAt: number | null;
	phrase: {
		start: string;
		categoryName: string;
		categoryTheme: CategoryTheme;
		/** Só na revelação. */
		answer: string | null;
		source: string | null;
	};
	restarted: boolean;
	/** `score` já com a rodada revelada. */
	players: (MeiaPalavraPlayer & { sent: boolean })[];
	/** Id de quem vê, ou null se não está na partida. */
	me: string | null;
	myAnswer: string | null;
	/** Só na revelação: quem acertou, quem errou (na ordem de chegada) e quem não respondeu. */
	entries: MeiaPalavraEntryView[] | null;
	/** Só para o anfitrião e fora da escrita (o id da frase pode entregar a resposta): vai para o localStorage. */
	history?: SePassouHistory;
}
