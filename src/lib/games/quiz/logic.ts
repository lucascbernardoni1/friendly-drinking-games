import type { CategoryTheme } from '#lib/categorias/temas.ts';
import { shuffle } from '#lib/utils/random.ts';
import rawData from './data.json';
import type { QuizData, QuizQuestion, QuizTurn } from './types.ts';

/** Limite de rodadas para a partida não ficar longa demais com poucos jogadores. */
export const MAX_ROUNDS = 5;

/** Tema do card de cada categoria. Categoria nova no data.json precisa entrar aqui. */
const THEMES: Readonly<Record<string, CategoryTheme>> = {
	Animais: 'animais',
	Arte: 'arte',
	Brasil: 'brasil',
	Ciência: 'ciencia',
	'Cinema e TV': 'cinema',
	'Corpo humano': 'corpo',
	Esporte: 'esporte',
	Geografia: 'mapa',
	História: 'historia',
	Literatura: 'letras',
	Matemática: 'ciencia',
	Mundo: 'mapa',
	Música: 'musica'
};

function themeOf(category: string): CategoryTheme {
	const theme = THEMES[category];
	if (!theme) throw new Error(`quiz: categoria "${category}" sem tema em logic.ts.`);
	return theme;
}

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateQuizData(data: QuizData): QuizData {
	if (data.questions.length === 0) throw new Error('quiz/data.json: nenhuma pergunta.');
	data.questions.forEach((q, i) => {
		const where = `quiz/data.json: pergunta ${i + 1} ("${q.question}")`;
		themeOf(q.category);
		if (q.options.length < 2) throw new Error(`${where} precisa de pelo menos 2 alternativas.`);
		if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) {
			throw new Error(`${where} tem "answer" fora do intervalo de "options".`);
		}
		if (new Set(q.options).size !== q.options.length) {
			throw new Error(`${where} tem alternativas repetidas.`);
		}
	});
	return data;
}

export const quizData = validateQuizData(rawData);

/** Quantas rodadas cabem sem repetir perguntas (entre 1 e MAX_ROUNDS). */
export function roundsFor(playerCount: number, questionCount: number): number {
	return Math.min(MAX_ROUNDS, Math.max(1, Math.floor(questionCount / playerCount)));
}

/**
 * Monta a sequência de turnos: perguntas e alternativas embaralhadas,
 * jogadores se revezando em ordem. Só repete perguntas se houver menos
 * perguntas do que turnos.
 */
export function buildTurns(
	playerCount: number,
	questions: readonly QuizQuestion[],
	rounds: number = roundsFor(playerCount, questions.length)
): QuizTurn[] {
	const turnCount = playerCount * rounds;
	const turns: QuizTurn[] = [];
	let deck: QuizQuestion[] = [];

	for (let i = 0; i < turnCount; i++) {
		if (deck.length === 0) deck = shuffle(questions);
		const q = deck.pop();
		if (!q) break;
		turns.push({
			playerIndex: i % playerCount,
			category: q.category,
			theme: themeOf(q.category),
			question: q.question,
			options: shuffle(q.options.map((text, index) => ({ text, correct: index === q.answer })))
		});
	}

	return turns;
}
