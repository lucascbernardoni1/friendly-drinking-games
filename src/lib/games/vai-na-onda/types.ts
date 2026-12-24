import type { SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface VaiNaOndaCategory {
	id: string;
	name: string;
	theme: CategoryTheme;
}

export interface VaiNaOndaPrompt {
	/** Identificador estável, kebab-case. Fica salvo no navegador: nunca mude o id de uma pergunta publicada. */
	id: string;
	category: string;
	/** O que aparece na tela: "Uma fruta vermelha". */
	text: string;
}

export interface VaiNaOndaData {
	categories: VaiNaOndaCategory[];
	prompts: VaiNaOndaPrompt[];
}

/** Forma que o TypeScript infere do JSON (cor ainda é string). */
export interface VaiNaOndaRawData {
	categories: { id: string; name: string; theme: string }[];
	prompts: VaiNaOndaPrompt[];
}

/** Resposta enviada. O estado guarda na ordem de chegada. */
export interface VaiNaOndaAnswer {
	/** Id do lugar na sala. */
	id: string;
	text: string;
	/** Grupo que o app deu na revelação (null antes dela). */
	auto: string | null;
	/** Grupo de agora: começa igual a `auto`, e a anfitriã junta grupos. */
	group: string | null;
}

export interface VaiNaOndaPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	/** Pontos das rodadas que já passaram (a que está na revelação entra ao passar). */
	score: number;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** writing (todo mundo escreve) → revealed (grupos e pontos) → writing … → end */
export type VaiNaOndaPhase = 'writing' | 'revealed' | 'end';

export interface VaiNaOndaSettings {
	rounds: number;
	/** Segundos para escrever. */
	seconds: number;
}

/** Estado da partida no servidor. Tem de ser JSON puro (sem undefined): é salvo no storage da sala. */
export interface VaiNaOndaState {
	phase: VaiNaOndaPhase;
	players: VaiNaOndaPlayer[];
	round: number;
	totalRounds: number;
	answerMs: number;
	/** Conta as perguntas mostradas (sobe ao pular e na próxima rodada). Toda ação traz o turn que viu. */
	turn: number;
	promptId: string;
	/** Horas do servidor: começo da partida, pergunta na tela e revelação (null fora dela). */
	startedAt: number;
	openedAt: number;
	revealedAt: number | null;
	/** Respostas da rodada, na ordem de chegada. Nunca saem na visão de outra pessoa antes de revelar. */
	answers: VaiNaOndaAnswer[];
	history: SePassouHistory;
	/** O histórico de perguntas recomeçou nesta pergunta. */
	restarted: boolean;
}

/** `turn` é o da pergunta que estava na tela: ação de pergunta que já passou é recusada. */
export type VaiNaOndaAction =
	| { type: 'answer'; text: string; turn: number }
	/** Aviso automático: o tempo acabou, ou todos os que restam enviaram. */
	| { type: 'close'; turn: number }
	/** A anfitriã junta o grupo `from` no grupo `into`. */
	| { type: 'merge'; from: string; into: string; turn: number }
	/** A anfitriã desfaz as junções de um grupo: cada resposta volta ao grupo do app. */
	| { type: 'split'; group: string; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

/** Grupo da revelação. */
export interface VaiNaOndaGroupView {
	id: string;
	/** O texto mais escrito no grupo. */
	label: string;
	/** Textos diferentes que caíram no grupo, na ordem de chegada (um só quando todos escreveram igual). */
	texts: string[];
	members: { id: string; name: string }[];
	/** Pontos de cada membro nesta rodada. */
	points: number;
	/** É o maior grupo (com 2 ou mais pessoas): "A onda". */
	wave: boolean;
	/** A anfitriã juntou grupos do app aqui (dá para separar). */
	joined: boolean;
}

/** O que um aparelho vê da partida. */
export interface VaiNaOndaView {
	phase: VaiNaOndaPhase;
	round: number;
	totalRounds: number;
	turn: number;
	startedAt: number;
	openedAt: number;
	answerMs: number;
	revealedAt: number | null;
	prompt: {
		text: string;
		categoryName: string;
		categoryTheme: CategoryTheme;
	};
	restarted: boolean;
	/** `score` já com a rodada revelada. */
	players: (VaiNaOndaPlayer & { sent: boolean })[];
	/** Id de quem vê, ou null se não está na partida. */
	me: string | null;
	myAnswer: string | null;
	/** Só na revelação: grupos do maior para o menor. */
	groups: VaiNaOndaGroupView[] | null;
	/** Só na revelação: quem joga e não respondeu. */
	silent: { id: string; name: string }[] | null;
	/** Só para a anfitriã e fora da escrita: vai para o localStorage. */
	history?: SePassouHistory;
}
