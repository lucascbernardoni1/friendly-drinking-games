import type { CategoryTheme } from '#lib/categorias/temas.ts';

/** Formato de uma pergunta em data.json. */
export interface QuizQuestion {
	category: string;
	question: string;
	/** Alternativas na ordem do arquivo (são embaralhadas a cada partida). Mínimo 2. */
	options: string[];
	/** Índice da alternativa correta em `options`. */
	answer: number;
}

/** Formato completo de src/lib/games/quiz/data.json. */
export interface QuizData {
	questions: QuizQuestion[];
}

/** Alternativa já embaralhada, pronta para exibir. */
export interface QuizOption {
	text: string;
	correct: boolean;
}

/** Um turno da partida: um jogador responde uma pergunta. */
export interface QuizTurn {
	playerIndex: number;
	category: string;
	theme: CategoryTheme;
	question: string;
	options: QuizOption[];
}

export interface QuizPlayer {
	name: string;
	score: number;
}

export type QuizPhase = 'setup' | 'pass' | 'question' | 'feedback' | 'end';
