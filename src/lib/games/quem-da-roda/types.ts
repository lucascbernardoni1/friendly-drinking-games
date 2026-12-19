export type QuemDaRodaLevel = 'leve' | 'picante';

/** Filtro de clima escolhido pelo anfitrião na espera da sala. */
export type QuemDaRodaFilter = 'tudo' | QuemDaRodaLevel;

export interface QuemDaRodaPrompt {
	id: string;
	level: QuemDaRodaLevel;
	text: string;
}

export interface QuemDaRodaData {
	prompts: QuemDaRodaPrompt[];
}

export interface QuemDaRodaRawData {
	prompts: { id: string; level: string; text: string }[];
}

export interface QuemDaRodaPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	lives: number;
	/** Rodada em que zerou vidas ou saiu da sala; null enquanto ainda está vivo. */
	eliminatedRound: number | null;
	/** Saiu da sala (ou foi tirado) no meio da partida. */
	left: boolean;
}

/** voting (votos em segredo) → revealed (votos abertos + quem perdeu vida) → voting … → end */
export type QuemDaRodaPhase = 'voting' | 'revealed' | 'end';

export interface VoteTally {
	targetId: string;
	targetName: string;
	voterIds: string[];
	voterNames: string[];
	/** Está no topo dos votos desta rodada (maioria ou empate no topo). */
	isMajority: boolean;
}

export interface QuemDaRodaRoundResult {
	/** Pessoas votadas, da mais votada para a menos votada. */
	tallies: VoteTally[];
	/** Ids das pessoas no topo da votação (vazio se ninguém votou). */
	majorityTargetIds: string[];
	/** Vivos que perderam 1 vida nesta rodada (votaram fora da maioria ou não votaram). */
	losers: string[];
	/** Ativos da rodada que não votaram antes da revelação. */
	missingIds: string[];
	missingNames: string[];
}

export interface QuemDaRodaSettings {
	level: QuemDaRodaFilter;
}

export interface QuemDaRodaCarry {
	used: string[];
}

/** Estado da partida no servidor. JSON puro (sem undefined): salvo no storage da sala. */
export interface QuemDaRodaState {
	phase: QuemDaRodaPhase;
	level: QuemDaRodaFilter;
	players: QuemDaRodaPlayer[];
	round: number;
	/** Sobe a cada pergunta nova, pulo ou revelação: ações atrasadas são recusadas. */
	turn: number;
	promptId: string;
	/** Votos da rodada por id do votante -> id do votado. Nunca sai antes de revelar. */
	votes: Record<string, string>;
	result: QuemDaRodaRoundResult | null;
	used: string[];
	restarted: boolean;
}

export type QuemDaRodaAction =
	| { type: 'vote'; targetId: string; turn: number }
	| { type: 'reveal'; turn: number }
	| { type: 'skip'; turn: number }
	| { type: 'next'; turn: number };

export interface QuemDaRodaPromptView {
	id: string;
	text: string;
	level: QuemDaRodaLevel;
}

export interface QuemDaRodaPlayerView extends QuemDaRodaPlayer {
	/** Já votou nesta rodada. */
	voted: boolean;
}

/** O que cada celular vê da partida (votos alheios escondidos até revelar). */
export interface QuemDaRodaView {
	phase: QuemDaRodaPhase;
	level: QuemDaRodaFilter;
	round: number;
	turn: number;
	prompt: QuemDaRodaPromptView;
	restarted: boolean;
	players: QuemDaRodaPlayerView[];
	isPlayer: boolean;
	/** Em quem quem está vendo votou nesta rodada (null antes de votar). */
	myVote: string | null;
	/** Só em revealed. */
	result: QuemDaRodaRoundResult | null;
}
