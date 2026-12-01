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

/** Par já decidido para a rodada: a galera recebe `real`, o impostor recebe `fake`. */
export interface OrientedPair {
	real: string;
	fake: string;
}

/** A palavra que um jogador vê na distribuição. */
export interface Hand {
	name: string;
	word: string;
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
