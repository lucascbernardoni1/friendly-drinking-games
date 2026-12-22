// Correção do Tarja preta: comparação aproximada entre o palpite do Detetive e as respostas do item.
// Puro, roda no servidor e nos testes. Quando erra por rigor, o anfitrião pode aceitar na revelação.
import { editDistance, normalizeText } from '#lib/utils/text.ts';
import type { TarjaPretaItem } from './types.ts';

/** Caracteres de controle, invisíveis (ZWSP/BOM) e controles bidirecionais (BiDi). */
const CONTROL_OR_BIDI_RE = /[\u0000-\u001F\u007F-\u009F\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/;
const CONTROL_OR_BIDI_GLOBAL = /[\u0000-\u001F\u007F-\u009F\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

export const MAX_GUESS_LENGTH = 80;
/** Limite bruto aceito na rede antes de higienizar/cortar o palpite. */
export const MAX_RAW_GUESS_LENGTH = MAX_GUESS_LENGTH * 4;

const ARTICLES: ReadonlySet<string> = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas']);

/** Forma falada (já sem acento) → forma escrita. */
const SPOKEN: ReadonlyMap<string, string> = new Map([
	['pra', 'para'],
	['pro', 'para'],
	['pras', 'para'],
	['pros', 'para'],
	['ta', 'esta'],
	['to', 'estou'],
	['ce', 'voce']
]);

/** Sanitiza e limita o texto digitado pelo Detetive. */
export function cleanGuess(raw: string): string {
	return raw.replace(CONTROL_OR_BIDI_GLOBAL, ' ').trim().replace(/\s+/g, ' ').slice(0, MAX_GUESS_LENGTH);
}

/** Verifica se um texto contém caracteres de controle ou BiDi (usado na validação de dados). */
export function hasUnsafeChars(text: string): boolean {
	return CONTROL_OR_BIDI_RE.test(text);
}

const wordsOf = (text: string): string[] => normalizeText(text).split(' ').filter(Boolean);

/** Texto pronto para comparar: sem artigos (se sobrar palavra) e com formas faladas igualadas. */
function core(words: readonly string[]): string {
	const kept = words.filter((w) => !ARTICLES.has(w));
	return (kept.length > 0 ? kept : words).map((w) => SPOKEN.get(w) ?? w).join(' ');
}

/** Quantas letras erradas uma resposta de `length` caracteres (com espaços) perdoa. */
function tolerance(length: number): number {
	return length <= 4 ? 0 : Math.min(3, Math.max(1, Math.floor(length / 6)));
}

/** O palpite digitado vale para o item? */
export function matchesTarjaAnswer(
	typed: string,
	item: Pick<TarjaPretaItem, 'answer' | 'accept'>
): boolean {
	const cleaned = cleanGuess(typed);
	const typedWords = wordsOf(cleaned);
	if (typedWords.length === 0) return false;
	const candidate = core(typedWords);
	return [item.answer, ...(item.accept ?? [])].some((answer) => {
		const target = core(wordsOf(answer));
		if (target === '') return false;
		const limit = tolerance(target.length);
		return Math.abs(candidate.length - target.length) <= limit && editDistance(candidate, target) <= limit;
	});
}
