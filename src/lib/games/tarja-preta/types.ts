import type { SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { CategoryTheme } from '#lib/categorias/temas.ts';

export interface TarjaPretaCategory {
	id: string;
	name: string;
	theme: CategoryTheme;
}

export interface TarjaPretaItem {
	id: string;
	category: string;
	/** Resposta principal que o Detetive precisa acertar. */
	answer: string;
	/** Outras respostas válidas que a correção aceita além da principal. */
	accept?: string[];
	/** Frase descritiva (10 a 18 palavras) cujas palavras os censores cobrem com tarjas. */
	clue: string;
	/** Curiosidade ou contexto curto mostrado apenas na revelação. */
	note?: string;
}

export interface TarjaPretaData {
	categories: TarjaPretaCategory[];
	items: TarjaPretaItem[];
}

export interface TarjaPretaSettings {
	/** Quantas voltas (em cada volta, todos os jogadores são Detetive uma vez). */
	laps: number;
	/** Segundos na fase de passar tarja preta. */
	seconds: number;
}

export type TarjaPretaPhase = 'censoring' | 'guessing' | 'revealed' | 'end';

export type TarjaWordSize = 'sm' | 'md' | 'lg';

/** Palavra de um dossiê na visão de um cliente. `text === null` significa palavra ocultada pelo servidor. */
export interface TarjaTokenView {
	text: string | null;
	redacted: boolean;
	size: TarjaWordSize;
}

export interface TarjaPretaPlayer {
	id: string;
	name: string;
	/** Pontos acumulados das rodadas já encerradas (a rodada revelada é somada dinamicamente). */
	score: number;
	left: boolean;
}

export interface TarjaSubmission {
	id: string;
	/** Índices ordenados e únicos das palavras cobertas por tarja preta. */
	hidden: number[];
	visibleCount: number;
	auto: boolean;
}

export type TarjaStage = 0 | 1;

export interface TarjaAttempt {
	stage: TarjaStage;
	censorId: string;
	hidden: number[];
	visibleCount: number;
	/** Texto digitado pelo Detetive, ou null se tocou em "Não sei (passar)". */
	guess: string | null;
	/** Resultado da correção automática. */
	matched: boolean;
	/** Resultado vigente (pode ser alternado pelo anfitrião na revelação). */
	correct: boolean;
}

export type TarjaAbortReason = 'no-submissions' | 'detective-left';

export interface TarjaPretaState {
	phase: TarjaPretaPhase;
	players: TarjaPretaPlayer[];
	laps: number;
	round: number;
	totalRounds: number;
	censorMs: number;
	/** Sobe a cada nova rodada ou troca de item: recusa ações atrasadas. */
	turn: number;
	detectiveId: string;
	/** Próximos Detetives da partida. */
	queue: string[];
	itemId: string;
	/** Hora do servidor em que a partida começou (chave estável em "Jogar de novo"). */
	startedAt: number;
	/** Hora do servidor em que a fase de censura abriu. */
	openedAt: number;
	/** Hora do servidor em que a revelação abriu (null fora de `revealed`). */
	revealedAt: number | null;
	/** Envios da fase de censura, em ordem de chegada. */
	submissions: TarjaSubmission[];
	/** Fila de até 2 censores distintos escolhidos no leilão reverso (preenchida ao fechar a censura). */
	cascade: TarjaSubmission[];
	/** Tentativa atual durante `guessing` (0 = 1ª tentativa, 1 = 2ª chance). */
	stage: TarjaStage;
	/** Tentativas já registradas nesta rodada (0, 1 ou 2). */
	attempts: TarjaAttempt[];
	/** Motivo especial quando a rodada fechou sem disputa normal. */
	aborted: TarjaAbortReason | null;
	history: SePassouHistory;
	restarted: boolean;
}

export type TarjaPretaAction =
	| { type: 'censor'; hidden: number[]; auto: boolean; turn: number }
	| { type: 'close'; turn: number }
	| { type: 'guess'; text: string; stage: TarjaStage; turn: number }
	| { type: 'giveUp'; stage: TarjaStage; turn: number }
	| { type: 'judge'; stage: TarjaStage; correct: boolean; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

export interface TarjaPlayerView {
	id: string;
	name: string;
	score: number;
	left: boolean;
	isDetective: boolean;
	/** Na fase de censura, indica se o censor já travou as tarjas. */
	sent: boolean;
}

export interface TarjaAttemptView {
	stage: TarjaStage;
	censorId: string;
	censorName: string;
	visibleCount: number;
	tokens: TarjaTokenView[];
	guess: string | null;
	matched: boolean;
	correct: boolean;
	byTable: boolean;
	/** Verdadeiro na 2ª tentativa se o anfitrião aceitou retroativamente a 1ª. */
	superseded: boolean;
	censorDelta: number;
	detectiveDelta: number;
}

export interface TarjaGalleryEntryView {
	censorId: string;
	censorName: string;
	visibleCount: number;
	auto: boolean;
	rank: number;
	selectedStage: TarjaStage | null;
	tokens: TarjaTokenView[];
}

export interface TarjaActiveDossierView {
	stage: TarjaStage;
	censorId: string;
	censorName: string;
	visibleCount: number;
	totalWords: number;
	tokens: TarjaTokenView[];
	hasSecondChance: boolean;
}

export interface TarjaPretaView {
	phase: TarjaPretaPhase;
	round: number;
	totalRounds: number;
	turn: number;
	startedAt: number;
	openedAt: number;
	censorMs: number;
	revealedAt: number | null;
	detectiveId: string;
	detectiveName: string;
	categoryName: string;
	categoryTheme: CategoryTheme;
	restarted: boolean;
	players: TarjaPlayerView[];
	/** Id de quem vê (null se estiver só aguardando a próxima partida). */
	me: string | null;
	isDetective: boolean;
	/** Preenchido apenas para censores em `censoring`/`guessing` e para todos em `revealed`. */
	answer: string | null;
	/** Preenchido apenas em `revealed`. */
	note: string | null;
	/** Palavras em aberto: só censores em `censoring` (para interagir) e todos em `revealed`. */
	clueWords: string[] | null;
	/** Tarjas já enviadas por este censor em `censoring` (null se ainda não travou ou não é censor). */
	myHidden: number[] | null;
	/** Dossiê ativo na fase `guessing`. Para Detetive/espectadores, palavras ocultas têm `text: null`. */
	activeDossier: TarjaActiveDossierView | null;
	/** Tentativas já feitas nesta rodada (em `guessing` com 2ª chance, mostra a 1ª falha; em `revealed`, todas). */
	attempts: TarjaAttemptView[];
	/** Pontos de cada jogador nesta rodada (só em `revealed`). */
	roundDeltas: Record<string, number> | null;
	/** Todos os envios ordenados do mais ousado ao mais seguro (só em `revealed`). */
	gallery: TarjaGalleryEntryView[] | null;
	aborted: TarjaAbortReason | null;
	/** Só o anfitrião recebe em `revealed` ou `end`, para salvar no aparelho sem vazar o segredo. */
	history?: SePassouHistory;
}
