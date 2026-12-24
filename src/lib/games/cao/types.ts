import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface CaoCategory {
	id: string;
	name: string;
	theme: CategoryTheme;
}

export interface CaoPrompt {
	id: string;
	category: string;
	/** Frase com "____" na lacuna ou pergunta direta sobre palavra/fato real. */
	prompt: string;
	/** Resposta verdadeira, curta e sem ponto final. */
	answer: string;
	/** Sinônimos ou grafias equivalentes barradas ao inventar um caô. */
	aliases?: string[];
	/** Curiosidade curta exibida na revelação. */
	note?: string;
}

export interface CaoData {
	categories: CaoCategory[];
	prompts: CaoPrompt[];
}

/** Forma que o TypeScript infere do JSON (strings abertas em vez de uniões). */
export interface CaoRawData {
	categories: { id: string; name: string; theme: string }[];
	prompts: CaoPrompt[];
}

export interface CaoPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	score: number;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** writing (inventar caôs) → voting (achar a verdade) → revealed (quem caiu em quem) → writing … → end */
export type CaoPhase = 'writing' | 'voting' | 'revealed' | 'end';

/** Opção montada pelo servidor ao abrir a votação (nunca sai crua em voting). */
export interface CaoOption {
	/** Id opaco sorteado após embaralhar ("o0", "o1"…): nunca entrega qual é a verdade. */
	id: string;
	text: string;
	isTruth: boolean;
	/** Ids dos jogadores que escreveram esse caô (vazio na verdade; >1 se houve texto igual). */
	authors: string[];
}

/** Opção como o celular a vê durante a votação (sem isTruth nem autores). */
export interface CaoOptionView {
	id: string;
	text: string;
	/** true se este caô foi escrito por quem está vendo (não pode votar nele). */
	own: boolean;
}

export interface CaoRevealOption {
	id: string;
	text: string;
	isTruth: boolean;
	authorIds: string[];
	authorNames: string[];
	voterIds: string[];
	voterNames: string[];
	/** Pontos que cada autor ganhou com este caô (0 na verdade). */
	foolPoints: number;
}

export interface CaoRoundGain {
	id: string;
	name: string;
	/** Acertou a verdade (+2 pts). */
	foundTruth: boolean;
	/** Quantas pessoas caíram no caô deste jogador. */
	fooledCount: number;
	/** Total ganho nesta rodada. */
	points: number;
}

export interface CaoRoundResult {
	answer: string;
	note?: string;
	/** Verdade primeiro, depois os caôs ordenados de quem enganou mais pra menos. */
	options: CaoRevealOption[];
	/** Pontuação ganha na rodada, do maior para o menor. */
	gains: CaoRoundGain[];
}

export interface CaoSettings {
	/** Total de rodadas da partida (5, 7 ou 10). */
	rounds: number;
}

export interface CaoCarry {
	used: string[];
	lastCategory: string | null;
}

export type BluffRejection = 'truth';

/** Estado da partida no servidor. JSON puro (sem undefined): salvo no storage da sala. */
export interface CaoState {
	phase: CaoPhase;
	players: CaoPlayer[];
	round: number;
	totalRounds: number;
	/** Sobe a cada pergunta nova, troca de fase ou pulo: ações atrasadas são recusadas. */
	turn: number;
	promptId: string;
	/** Semente sorteada para embaralhar as opções (usada também se leave() abrir a votação). */
	shuffleSeed: number;
	/** Caôs enviados na rodada por id do lugar. Nunca sai antes de voting/revealed. */
	bluffs: Record<string, string>;
	/** Aviso individual da última tentativa recusada (ex.: digitou a verdade). Só sai para o próprio jogador. */
	rejected: Record<string, { reason: BluffRejection; attempt: number }>;
	/** Opções embaralhadas na fase de votação (vazio em writing). */
	options: CaoOption[];
	/** Votos da rodada por id do lugar -> id da opção. */
	votes: Record<string, string>;
	result: CaoRoundResult | null;
	used: string[];
	lastCategory: string | null;
	restarted: boolean;
}

export type CaoAction =
	| { type: 'bluff'; text: string; turn: number }
	| { type: 'open-vote'; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'vote'; optionId: string; turn: number }
	| { type: 'reveal'; turn: number }
	| { type: 'next'; turn: number };

export interface CaoPromptView {
	id: string;
	text: string;
	categoryName: string;
	categoryTheme: CategoryTheme;
}

export interface CaoPlayerView extends CaoPlayer {
	/** Já mandou o caô (em writing) ou já votou (em voting). */
	done: boolean;
}

/** O que cada celular vê da partida (verdade e autoria filtradas pelo servidor). */
export interface CaoView {
	phase: CaoPhase;
	round: number;
	totalRounds: number;
	turn: number;
	prompt: CaoPromptView;
	restarted: boolean;
	players: CaoPlayerView[];
	isPlayer: boolean;
	/** Próprio caô enviado em writing (null antes de enviar ou fora da partida). */
	myBluff: string | null;
	/** Aviso se a última tentativa bateu com a verdade (só pro próprio celular). */
	myNotice: BluffRejection | null;
	/** Contador de tentativas recusadas (permite re-avisar se tentar de novo e bater na verdade). */
	myAttempt: number;
	/** Opções embaralhadas durante voting (vazio nas outras fases). */
	options: CaoOptionView[];
	/** Id da opção em que este jogador votou em voting. */
	myVote: string | null;
	/** Só em revealed. */
	result: CaoRoundResult | null;
}
