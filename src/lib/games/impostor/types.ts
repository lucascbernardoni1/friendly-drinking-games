/** Um par do data.json. Qual das duas palavras é a real é sorteado a cada rodada. */
export interface ImpostorPair {
	a: string;
	b: string;
	/** Só para organizar e equilibrar o conteúdo; não aparece na tela. */
	category: string;
}

export interface ImpostorData {
	pairs: ImpostorPair[];
}

/**
 * Par já decidido para a rodada: a galera recebe `real`, o impostor recebe `fake`.
 * `fake` é null quando o impostor sabe que é o impostor: ele joga sem palavra.
 */
export interface OrientedPair {
	real: string;
	fake: string | null;
}

/** A palavra que um jogador vê na distribuição. */
export interface Hand {
	name: string;
	/** null = é o impostor e sabe disso. */
	word: string | null;
}

/** Resultado do sorteio de uma rodada. */
export interface Deal extends OrientedPair {
	impostor: string;
	/** Quem começa perguntando. Sorteado independente do impostor (pode ser ele). */
	starter: string;
	/** Na ordem de passar o celular. */
	hands: Hand[];
}

export type ImpostorPhase =
	| 'setup'
	| 'lobby'
	| 'pick-out'
	| 'pass-out'
	| 'preview'
	| 'custom'
	| 'pick-impostor'
	| 'pass'
	| 'word'
	| 'discuss'
	| 'reveal';

// Modo sala (cada um no seu celular). Estado guardado no servidor: JSON puro.

/** choosing (alguém de fora escolhe o par) → talking → voting → reveal; cancelled = rodada cancelada. */
export type ImpostorSalaPhase = 'choosing' | 'talking' | 'voting' | 'reveal' | 'cancelled';

export interface ImpostorSalaPlayer {
	/** Id do lugar na sala. */
	id: string;
	name: string;
	/** Saiu da sala (ou foi tirado) no meio da rodada. */
	left: boolean;
}

/** Uma rodada é uma partida da sala: "Próxima rodada" é o `start` de novo. */
export interface ImpostorSalaState {
	phase: ImpostorSalaPhase;
	round: number;
	/** Sobe a cada mudança que a tela mostra (e entre rodadas, pelo carry). Toda ação traz o turn que viu. */
	turn: number;
	/** Na ordem de entrada da sala. */
	players: ImpostorSalaPlayer[];
	/** Quem fica de fora: escolhe o par, não recebe palavra, não vota. */
	outId: string | null;
	/** O impostor é avisado e joga sem palavra (`pair.fake` null). */
	impostorKnows: boolean;
	/** Par da rodada; em 'choosing', o par mostrado a quem está de fora. */
	pair: OrientedPair | null;
	impostorId: string | null;
	starterId: string | null;
	/** Quem votou → em quem. Nunca sai na visão de ninguém antes da revelação. */
	votes: Record<string, string>;
	/** Chaves (pairKey) dos pares já sorteados na sala. */
	used: string[];
}

export interface ImpostorSalaSettings {
	outId: string | null;
	impostorKnows: boolean;
}

/** O que passa de uma rodada para a próxima na mesma sala. */
export interface ImpostorSalaCarry {
	round: number;
	turn: number;
	used: string[];
}

export type ImpostorSalaAction =
	| { type: 'draw'; turn: number }
	| { type: 'deal'; turn: number; custom: OrientedPair | null; impostor: string | null }
	| { type: 'cancel'; turn: number }
	| { type: 'open-vote'; turn: number }
	| { type: 'vote'; turn: number; target: string }
	| { type: 'reveal'; turn: number };

/** 'player' vale para o impostor e para os outros; só `isImpostor` avisa o impostor, com a opção ligada. */
export type ImpostorSalaRole = 'out' | 'player' | 'watching';

/** O que um celular vê da rodada. */
export interface ImpostorSalaView {
	phase: ImpostorSalaPhase;
	round: number;
	turn: number;
	players: (ImpostorSalaPlayer & { out: boolean; voted: boolean })[];
	role: ImpostorSalaRole;
	/** Opção da rodada, visível para todos. */
	impostorKnows: boolean;
	/** Só true no celular do próprio impostor e com `impostorKnows`. */
	isImpostor: boolean;
	starterId: string | null;
	myWord: string | null;
	myVote: string | null;
	/** Quem está de fora: sempre. Os outros: só em 'reveal'. */
	pair: OrientedPair | null;
	/** Quem está de fora: depois do `deal`. Os outros: só em 'reveal'. */
	impostorId: string | null;
	/** Só em 'reveal'. */
	votes: Record<string, string> | null;
}
