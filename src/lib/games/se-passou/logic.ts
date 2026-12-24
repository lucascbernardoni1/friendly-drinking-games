import rawData from './data.json';
import type {
	SePassouCategory,
	SePassouCategoryColor,
	SePassouData,
	SePassouQuestion,
	SePassouRawData
} from './types.ts';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Cores aceitas numa categoria (as de Chip, menos branco e laranja). */
const CATEGORY_COLORS: readonly SePassouCategoryColor[] = [
	'pink',
	'yellow',
	'blue',
	'teal',
	'lime',
	'tan',
	'cyan',
	'lilac'
];

function isCategoryColor(value: string): value is SePassouCategoryColor {
	return (CATEGORY_COLORS as readonly string[]).includes(value);
}

/** true se for "AAAA-MM-DD" e uma data que existe (rejeita 2026-02-30). */
function isIsoDate(value: string): boolean {
	const match = ISO_DATE.exec(value);
	if (!match) return false;
	const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	);
}

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateSePassouData(data: SePassouRawData): SePassouData {
	if (data.categories.length === 0) throw new Error('se-passou/data.json: nenhuma categoria.');
	if (data.questions.length === 0) throw new Error('se-passou/data.json: nenhuma pergunta.');

	const categories: SePassouCategory[] = [];
	const usedColors = new Set<string>();
	for (const c of data.categories) {
		const where = `se-passou/data.json: categoria "${c.id}"`;
		if (!KEBAB_CASE.test(c.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (categories.some((other) => other.id === c.id)) throw new Error(`${where} está repetida.`);
		if (c.name.trim() === '') throw new Error(`${where} está sem nome.`);
		if (!isCategoryColor(c.color)) {
			throw new Error(`${where} tem cor inválida "${c.color}" (use ${CATEGORY_COLORS.join(', ')}).`);
		}
		if (usedColors.has(c.color)) throw new Error(`${where} repete a cor "${c.color}".`);
		usedColors.add(c.color);
		categories.push({ id: c.id, name: c.name, color: c.color });
	}

	const seenTexts = new Set<string>();
	const seenIds = new Set<string>();
	const categoryIds = new Set(categories.map((c) => c.id));
	data.questions.forEach((q, i) => {
		const where = `se-passou/data.json: pergunta ${i + 1} ("${q.question}")`;
		if (!KEBAB_CASE.test(q.id)) throw new Error(`${where} tem id "${q.id}" fora do formato kebab-case.`);
		if (seenIds.has(q.id)) throw new Error(`${where} repete o id "${q.id}".`);
		if (!categoryIds.has(q.category)) throw new Error(`${where} tem categoria "${q.category}" que não existe.`);
		if (q.question.trim() === '') throw new Error(`${where} está vazia.`);
		if (!Number.isFinite(q.answer)) throw new Error(`${where} tem "answer" que não é um número.`);
		// A tela mostra no máximo 2 casas: mais que isso exibiria uma resposta diferente do dado.
		if (Number(q.answer.toFixed(2)) !== q.answer) {
			throw new Error(`${where} tem "answer" com mais de 2 casas decimais (mude a unidade).`);
		}
		if (seenTexts.has(q.question)) throw new Error(`${where} está repetida.`);
		if (q.asOf !== undefined && !isIsoDate(q.asOf)) {
			throw new Error(`${where} tem "asOf" inválido (use AAAA-MM-DD).`);
		}
		seenIds.add(q.id);
		seenTexts.add(q.question);
	});

	for (const c of categories) {
		if (!data.questions.some((q) => q.category === c.id)) {
			throw new Error(`se-passou/data.json: categoria "${c.id}" não tem nenhuma pergunta.`);
		}
	}

	return { categories, questions: data.questions };
}

export const sePassouData = validateSePassouData(rawData);

const categoriesById = new Map(sePassouData.categories.map((c) => [c.id, c]));

/** Categoria pelo id. A validação garante que toda pergunta aponta para uma que existe. */
export function getCategory(id: string): SePassouCategory {
	const category = categoriesById.get(id);
	if (!category) throw new Error(`Se passou: categoria desconhecida "${id}".`);
	return category;
}
