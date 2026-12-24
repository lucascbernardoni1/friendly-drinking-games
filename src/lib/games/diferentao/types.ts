// As perguntas têm o mesmo formato das do Vai na onda (`VaiNaOndaData`).
import type { CategoryTheme } from '#lib/categorias/temas.ts';
import type { SePassouHistory } from '#lib/games/se-passou/draw.ts';

/** Resposta enviada. O estado guarda na ordem de chegada. */
export interface DiferentaoAnswer {
	/** Id do lugar na sala. */
	id: string;
	text: string;
	/** Grupo que o app deu na revelação (null antes dela). Muda se o anfitrião separa um grupo do app. */
	auto: string | null;
	/** Grupo de agora: começa igual a `auto`, e o anfitrião junta grupos. */
	group: string | null;
	/** Falso quando o anfitrião invalida. Todas as respostas de um grupo têm a mesma validade. */
	valid: boolean;
}

export interface DiferentaoPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	/** Pontos das rodadas que já passaram (a que está na revelação entra ao passar). */
	score: number;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** writing (todo mundo escreve) → revealed (grupos e pontos) → writing … → end */
export type DiferentaoPhase = 'writing' | 'revealed' | 'end';

export interface DiferentaoSettings {
	rounds: number;
	/** Segundos para escrever. */
	seconds: number;
}

/** Estado da partida no servidor. Tem de ser JSON puro (sem undefined): é salvo no storage da sala. */
export interface DiferentaoState {
	phase: DiferentaoPhase;
	players: DiferentaoPlayer[];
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
	answers: DiferentaoAnswer[];
	history: SePassouHistory;
	/** O histórico de perguntas recomeçou nesta pergunta. */
	restarted: boolean;
}

/** `turn` é o da pergunta que estava na tela: ação de pergunta que já passou é recusada. */
export type DiferentaoAction =
	| { type: 'answer'; text: string; turn: number }
	/** Aviso automático: o tempo acabou, ou todos os que restam enviaram. */
	| { type: 'close'; turn: number }
	/** O anfitrião junta o grupo `from` no grupo `into`. */
	| { type: 'merge'; from: string; into: string; turn: number }
	/** O anfitrião invalida (ou volta a aceitar) as respostas de um grupo. */
	| { type: 'judge'; group: string; valid: boolean; turn: number }
	/** O anfitrião desfaz as junções de um grupo; sem junção, separa os textos que o app juntou. */
	| { type: 'split'; group: string; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

/** Grupo da revelação. */
export interface DiferentaoGroupView {
	id: string;
	/** O texto mais escrito no grupo. */
	label: string;
	/** Textos diferentes que caíram no grupo, na ordem de chegada (um só quando todos escreveram igual). */
	texts: string[];
	members: { id: string; name: string }[];
	/** Ponto de quem está no grupo nesta rodada: 1 na resposta única e válida. */
	points: number;
	valid: boolean;
	/** Dá para separar: o anfitrião juntou grupos aqui, ou o app juntou textos diferentes. */
	splittable: boolean;
}

/** O que um aparelho vê da partida. */
export interface DiferentaoView {
	phase: DiferentaoPhase;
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
	players: (DiferentaoPlayer & { sent: boolean })[];
	/** Id de quem vê, ou null se não está na partida. */
	me: string | null;
	myAnswer: string | null;
	/** Só na revelação: respostas únicas primeiro, depois as repetidas (as maiores antes). */
	groups: DiferentaoGroupView[] | null;
	/** Só na revelação: quem joga e não respondeu. */
	silent: { id: string; name: string }[] | null;
	/** Só para o anfitrião e fora da escrita: vai para o localStorage. */
	history?: SePassouHistory;
}
