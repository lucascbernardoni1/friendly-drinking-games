// Regras puras do Meia palavra: pontos da rodada, opções da partida e validação das frases.
// Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import { parseCategoryTheme, type CategoryTheme } from '#lib/categorias/temas.ts';
import { normalizeText } from '#lib/utils/text.ts';
import { matchesAnswer } from './match.ts';
import type {
	MeiaPalavraAnswer,
	MeiaPalavraCategory,
	MeiaPalavraData,
	MeiaPalavraRawData
} from './types.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const MAX_ANSWER_LENGTH = 80;
export const HIT_POINTS = 2;
/** Extra de quem acertou primeiro. */
export const FIRST_BONUS = 1;

export const ROUND_OPTIONS: readonly number[] = [5, 10, 15, 20];
export const DEFAULT_ROUNDS = 10;
export const SECONDS_OPTIONS: readonly number[] = [15, 30, 45, 60];
export const DEFAULT_SECONDS = 30;

/** Resposta como fica guardada: uma linha, sem espaço sobrando, dentro do limite. */
export function cleanAnswer(raw: string): string {
	return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH).trim();
}

/** Pontos de quem respondeu e quem levou o extra. `answers` vem na ordem de chegada. */
export function roundPoints(answers: readonly MeiaPalavraAnswer[]): {
	points: Record<string, number>;
	first: string | null;
} {
	const first = answers.find((a) => a.correct && a.onTime)?.id ?? null;
	const points: Record<string, number> = {};
	for (const { id, correct } of answers) {
		points[id] = correct ? HIT_POINTS + (id === first ? FIRST_BONUS : 0) : 0;
	}
	return { points, first };
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro faz o TypeScript validar a
 * estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateMeiaPalavraData(data: MeiaPalavraRawData): MeiaPalavraData {
	if (data.phrases.length === 0) throw new Error('meia-palavra/data.json: nenhuma frase.');

	const categories: MeiaPalavraCategory[] = [];
	const usedThemes = new Set<CategoryTheme>();
	for (const c of data.categories) {
		const where = `meia-palavra/data.json: categoria "${c.id}"`;
		if (!KEBAB_CASE.test(c.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (categories.some((other) => other.id === c.id)) throw new Error(`${where} está repetida.`);
		if (c.name.trim() === '') throw new Error(`${where} está sem nome.`);
		if (!data.phrases.some((p) => p.category === c.id)) throw new Error(`${where} não tem nenhuma frase.`);
		categories.push({ id: c.id, name: c.name, theme: parseCategoryTheme(c.theme, where, usedThemes) });
	}

	const ids = new Set<string>();
	const starts = new Set<string>();
	data.phrases.forEach((p, i) => {
		const where = `meia-palavra/data.json: frase ${i + 1} ("${p.id}")`;
		if (!KEBAB_CASE.test(p.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (ids.has(p.id)) throw new Error(`${where} tem id repetido.`);
		ids.add(p.id);
		if (!categories.some((c) => c.id === p.category)) {
			throw new Error(`${where} usa categoria desconhecida "${p.category}".`);
		}

		const start = normalizeText(p.start);
		const answer = normalizeText(p.answer);
		if (start === '') throw new Error(`${where} está sem começo.`);
		if (starts.has(start)) throw new Error(`${where} repete o começo de outra frase.`);
		starts.add(start);
		if (answer === '') throw new Error(`${where} está sem resposta.`);
		if (` ${start} `.includes(` ${answer} `)) throw new Error(`${where} entrega a resposta no começo.`);
		if (p.source !== undefined && p.source.trim() === '') throw new Error(`${where} tem origem vazia.`);

		const accept = p.accept ?? [];
		for (const text of [p.answer, ...accept]) {
			if (text !== cleanAnswer(text)) {
				throw new Error(`${where} tem resposta com espaço sobrando ou mais de ${MAX_ANSWER_LENGTH} letras.`);
			}
		}
		accept.forEach((variant, n) => {
			if (normalizeText(variant) === '') throw new Error(`${where} tem variante vazia.`);
			if (matchesAnswer(variant, { ...p, accept: accept.filter((_, other) => other !== n) })) {
				throw new Error(`${where} tem variante que já valeria sem cadastrar ("${variant}").`);
			}
		});
	});

	return { categories, phrases: data.phrases };
}
