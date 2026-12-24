// Regras puras do Caô: normalização, checagem contra a verdade, embaralhamento sem duplicatas e placar.
// Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import { parseCategoryTheme, type CategoryTheme } from '#lib/categorias/temas.ts';
import type { ScoreEntry } from '#lib/types.ts';
import { randomInt, shuffle, type Rng } from '#lib/utils/random.ts';
import { normalizeText } from '#lib/utils/text.ts';
import type {
	CaoCategory,
	CaoData,
	CaoOption,
	CaoPlayer,
	CaoPrompt,
	CaoRawData,
	CaoRevealOption,
	CaoRoundGain,
	CaoRoundResult
} from './types.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const MAX_BLUFF_LENGTH = 70;
export const TRUTH_POINTS = 2;
export const FOOL_POINTS = 1;

export const ROUND_OPTIONS = [5, 7, 10] as const;
export const DEFAULT_ROUNDS = 5;

const LEADING_ARTICLE = /^(?:o|a|os|as|um|uma|uns|umas)\s+/;

export { normalizeText };

/** Tira artigo inicial ("um elefante" -> "elefante") para comparar com a resposta certa. */
export function stripLeadingArticle(normalized: string): string {
	return normalized.replace(LEADING_ARTICLE, '');
}

/**
 * Padroniza o texto de um caô para ficar no mesmo estilo visual da resposta verdadeira:
 * sem espaços duplicados, sem ponto final e com primeira letra maiúscula (preservando "iPhone").
 */
export function formatBluff(raw: string): string {
	const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_BLUFF_LENGTH).trim().replace(/\.+$/, '').trim();
	if (!cleaned) return '';
	const chars = [...cleaned];
	const first = chars[0]!;
	const second = chars[1];
	const isCamelCase = second !== undefined && second === second.toUpperCase() && second !== second.toLowerCase();
	if (isCamelCase) return cleaned;
	return first.toUpperCase() + chars.slice(1).join('');
}

/** true se o texto enviado bate com a resposta verdadeira ou algum dos sinônimos do prompt. */
export function matchesTruth(input: string, prompt: Pick<CaoPrompt, 'answer' | 'aliases'>): boolean {
	const norm = normalizeText(input);
	if (!norm) return false;
	const normCore = stripLeadingArticle(norm);
	const targets = [prompt.answer, ...(prompt.aliases ?? [])];
	return targets.some((candidate) => {
		const cNorm = normalizeText(candidate);
		if (!cNorm) return false;
		const cCore = stripLeadingArticle(cNorm);
		return norm === cNorm || normCore === cCore;
	});
}

/**
 * Monta as opções de votação: agrupa caôs idênticos (normalizados) numa opção só com vários autores,
 * junta a resposta verdadeira, embaralha tudo e dá ids opacos ("o0", "o1"…).
 */
export function buildVotingOptions(
	truth: string,
	bluffs: Readonly<Record<string, string>>,
	rng: Rng
): CaoOption[] {
	const grouped = new Map<string, { text: string; authors: string[] }>();
	for (const [playerId, text] of Object.entries(bluffs)) {
		const key = normalizeText(text);
		if (!key) continue;
		const existing = grouped.get(key);
		if (existing) {
			existing.authors.push(playerId);
		} else {
			grouped.set(key, { text, authors: [playerId] });
		}
	}

	const raw: Omit<CaoOption, 'id'>[] = [
		{ text: truth, isTruth: true, authors: [] },
		...[...grouped.values()].map((entry) => ({
			text: entry.text,
			isTruth: false,
			authors: entry.authors
		}))
	];

	return shuffle(raw, rng).map((option, index) => ({
		...option,
		id: `o${index}`
	}));
}

export function buildRoundResult(
	prompt: Pick<CaoPrompt, 'answer' | 'note'>,
	options: readonly CaoOption[],
	votes: Readonly<Record<string, string>>,
	players: readonly Pick<CaoPlayer, 'id' | 'name'>[]
): CaoRoundResult {
	const nameById = new Map(players.map((p) => [p.id, p.name]));
	const votersByOption = new Map<string, string[]>();
	for (const [voterId, optionId] of Object.entries(votes)) {
		const list = votersByOption.get(optionId);
		if (list) list.push(voterId);
		else votersByOption.set(optionId, [voterId]);
	}

	const foundTruth = new Set<string>();
	const fooledByAuthor = new Map<string, number>();

	const revealOptions: CaoRevealOption[] = options.map((opt) => {
		const voterIds = votersByOption.get(opt.id) ?? [];
		const voterNames = voterIds.map((id) => nameById.get(id) ?? id);
		const authorNames = opt.authors.map((id) => nameById.get(id) ?? id);
		if (opt.isTruth) {
			for (const id of voterIds) foundTruth.add(id);
			return {
				id: opt.id,
				text: opt.text,
				isTruth: true,
				authorIds: [],
				authorNames: [],
				voterIds,
				voterNames,
				foolPoints: 0
			};
		}
		const foolPoints = voterIds.length * FOOL_POINTS;
		for (const authorId of opt.authors) {
			fooledByAuthor.set(authorId, (fooledByAuthor.get(authorId) ?? 0) + voterIds.length);
		}
		return {
			id: opt.id,
			text: opt.text,
			isTruth: false,
			authorIds: opt.authors,
			authorNames,
			voterIds,
			voterNames,
			foolPoints
		};
	});

	// Verdade sempre primeiro; depois os caôs de quem enganou mais gente pra menos.
	revealOptions.sort((a, b) => {
		if (a.isTruth !== b.isTruth) return a.isTruth ? -1 : 1;
		return b.voterIds.length - a.voterIds.length;
	});

	const gains: CaoRoundGain[] = players.map((p) => {
		const hit = foundTruth.has(p.id);
		const fooledCount = fooledByAuthor.get(p.id) ?? 0;
		return {
			id: p.id,
			name: p.name,
			foundTruth: hit,
			fooledCount,
			points: (hit ? TRUTH_POINTS : 0) + fooledCount * FOOL_POINTS
		};
	});
	gains.sort((a, b) => b.points - a.points);

	return {
		answer: prompt.answer,
		...(prompt.note !== undefined && { note: prompt.note }),
		options: revealOptions,
		gains
	};
}

export interface DrawnPrompt {
	prompt: CaoPrompt;
	used: string[];
	lastCategory: string;
	restarted: boolean;
}

/** Sorteia um prompt sem repetir os de `used`, evitando a mesma categoria seguida quando possível. */
export function drawPrompt(
	prompts: readonly CaoPrompt[],
	used: readonly string[],
	lastCategory: string | null,
	rng: Rng
): DrawnPrompt {
	if (prompts.length === 0) throw new Error('Caô: nenhuma pergunta para sortear.');
	const usedSet = new Set(used);
	let pool = prompts.filter((p) => !usedSet.has(p.id));
	let nextUsed = [...used];
	let restarted = false;

	if (pool.length === 0) {
		pool = [...prompts];
		nextUsed = [];
		restarted = used.length > 0;
	}

	const otherCategory = lastCategory ? pool.filter((p) => p.category !== lastCategory) : pool;
	const candidates = otherCategory.length > 0 ? otherCategory : pool;
	const prompt = candidates[randomInt(candidates.length, rng)]!;
	nextUsed.push(prompt.id);

	return {
		prompt,
		used: nextUsed,
		lastCategory: prompt.category,
		restarted
	};
}

export function scoreEntries(players: readonly CaoPlayer[]): ScoreEntry[] {
	return players.map((p) => ({ name: p.name, score: p.score }));
}

export function isRoundOption(value: unknown): value is (typeof ROUND_OPTIONS)[number] {
	return typeof value === 'number' && (ROUND_OPTIONS as readonly number[]).includes(value);
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateCaoData(data: CaoRawData): CaoData {
	if (data.categories.length === 0) throw new Error('cao/data.json: nenhuma categoria.');
	if (data.prompts.length === 0) throw new Error('cao/data.json: nenhuma pergunta.');

	const categories: CaoCategory[] = [];
	const usedThemes = new Set<CategoryTheme>();
	for (const cat of data.categories) {
		const where = `cao/data.json: categoria "${cat.id}"`;
		if (!KEBAB_CASE.test(cat.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (categories.some((other) => other.id === cat.id)) throw new Error(`${where} está repetida.`);
		if (cat.name.trim() === '') throw new Error(`${where} está sem nome.`);
		categories.push({ id: cat.id, name: cat.name, theme: parseCategoryTheme(cat.theme, where, usedThemes) });
	}

	const categoryIds = new Set(categories.map((c) => c.id));
	const seenIds = new Set<string>();
	const seenPrompts = new Set<string>();
	data.prompts.forEach((p, i) => {
		const where = `cao/data.json: pergunta ${i + 1} ("${p.id}")`;
		if (!KEBAB_CASE.test(p.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (seenIds.has(p.id)) throw new Error(`${where} tem id repetido.`);
		seenIds.add(p.id);

		if (!categoryIds.has(p.category)) throw new Error(`${where} usa categoria desconhecida "${p.category}".`);
		if (p.prompt.trim() === '') throw new Error(`${where} está sem texto.`);
		if (seenPrompts.has(p.prompt)) throw new Error(`${where} está repetida.`);
		seenPrompts.add(p.prompt);

		const answer = p.answer.trim();
		if (answer === '') throw new Error(`${where} está sem resposta.`);
		if (answer.length > MAX_BLUFF_LENGTH) {
			throw new Error(`${where} tem resposta com mais de ${MAX_BLUFF_LENGTH} caracteres.`);
		}
		if (answer.endsWith('.')) {
			throw new Error(`${where} termina a resposta com ponto final (deixe sem ponto).`);
		}
		if (p.aliases) {
			for (const alias of p.aliases) {
				if (alias.trim() === '') throw new Error(`${where} tem sinônimo vazio.`);
			}
		}
	});

	for (const c of categories) {
		if (!data.prompts.some((p) => p.category === c.id)) {
			throw new Error(`cao/data.json: categoria "${c.id}" não tem nenhuma pergunta.`);
		}
	}

	return { categories, prompts: data.prompts };
}
