/** Formato de uma pergunta em data.json. */
export interface SePassouQuestion {
	question: string;
	/** A resposta certa. Pode ter casas decimais (ex.: 13.29). */
	answer: number;
	/** Unidade exibida junto da resposta: "gols", "km", "anos". Opcional. */
	unit?: string;
	/** Data em que a resposta foi conferida (ISO, "2026-11-30"), para respostas que mudam com o tempo. */
	asOf?: string;
}

/** Formato completo de src/lib/games/se-passou/data.json. */
export interface SePassouData {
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
