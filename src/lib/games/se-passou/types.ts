import type { CategoryTheme } from '#lib/categorias/temas.ts';

/** Categoria das perguntas, exibida no card com o fundo do tema. */
export interface SePassouCategory {
	/** Identificador estável, kebab-case. */
	id: string;
	/** Nome exibido na etiqueta. */
	name: string;
	theme: CategoryTheme;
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
	categories: (Omit<SePassouCategory, 'theme'> & { theme: string })[];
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
