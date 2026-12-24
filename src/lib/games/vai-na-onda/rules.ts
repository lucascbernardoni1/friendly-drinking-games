// Regras puras do Vai na onda: opções da partida, pontos da rodada e validação das perguntas.
// Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import { parseCategoryTheme, type CategoryTheme } from '#lib/categorias/temas.ts';
import { normalizeText } from '#lib/utils/text.ts';
import type {
	VaiNaOndaCategory,
	VaiNaOndaData,
	VaiNaOndaRawData
} from './types.ts';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const MAX_ANSWER_LENGTH = 40;

export const ROUND_OPTIONS: readonly number[] = [5, 8, 10, 12];
export const DEFAULT_ROUNDS = 8;
export const SECONDS_OPTIONS: readonly number[] = [20, 30, 45, 60];
export const DEFAULT_SECONDS = 30;

/** Resposta como fica guardada: uma linha, sem espaço sobrando, dentro do limite. */
export function cleanAnswer(raw: string): string {
	return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH).trim();
}

/** Pontos da rodada: 1 por pessoa que escreveu igual (tamanho do grupo menos 1). Sem grupo, zero. */
export function roundPoints(answers: readonly { id: string; group: string | null }[]): Record<string, number> {
	const sizes = new Map<string, number>();
	for (const { group } of answers) if (group !== null) sizes.set(group, (sizes.get(group) ?? 0) + 1);
	return Object.fromEntries(answers.map(({ id, group }) => [id, group === null ? 0 : sizes.get(group)! - 1]));
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro faz o TypeScript validar a
 * estrutura; aqui checamos o que o tipo não cobre. `file` entra nas mensagens de erro (o Diferentão usa a mesma).
 */
export function validatePrompts(file: string, data: VaiNaOndaRawData): VaiNaOndaData {
	if (data.prompts.length === 0) throw new Error(`${file}: nenhuma pergunta.`);

	const categories: VaiNaOndaCategory[] = [];
	const usedThemes = new Set<CategoryTheme>();
	for (const c of data.categories) {
		const where = `${file}: categoria "${c.id}"`;
		if (!KEBAB_CASE.test(c.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (categories.some((other) => other.id === c.id)) throw new Error(`${where} está repetida.`);
		if (c.name.trim() === '') throw new Error(`${where} está sem nome.`);
		if (!data.prompts.some((p) => p.category === c.id)) throw new Error(`${where} não tem nenhuma pergunta.`);
		categories.push({ id: c.id, name: c.name, theme: parseCategoryTheme(c.theme, where, usedThemes) });
	}

	const ids = new Set<string>();
	const texts = new Set<string>();
	data.prompts.forEach((p, i) => {
		const where = `${file}: pergunta ${i + 1} ("${p.id}")`;
		if (!KEBAB_CASE.test(p.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (ids.has(p.id)) throw new Error(`${where} tem id repetido.`);
		ids.add(p.id);
		if (!categories.some((c) => c.id === p.category)) {
			throw new Error(`${where} usa categoria desconhecida "${p.category}".`);
		}
		const text = normalizeText(p.text);
		if (text === '') throw new Error(`${where} está sem texto.`);
		if (texts.has(text)) throw new Error(`${where} repete o texto de outra pergunta.`);
		texts.add(text);
	});

	return { categories, prompts: data.prompts };
}

export const validateVaiNaOndaData = (data: VaiNaOndaRawData): VaiNaOndaData =>
	validatePrompts('vai-na-onda/data.json', data);
