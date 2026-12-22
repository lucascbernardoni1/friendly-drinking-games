// Regras puras do Tarja preta: tokenização, leilão reverso, cascata de 2ª chance, pontuação e validação.
// Sem Svelte nem JSON: roda no site, no Worker e nos testes Node.
import type { SurfaceColor } from '#lib/types.ts';
import { normalizeText } from '#lib/utils/text.ts';
import { hasUnsafeChars, matchesTarjaAnswer, MAX_GUESS_LENGTH } from './match.ts';
import type {
	TarjaAttempt,
	TarjaPretaCategory,
	TarjaPretaData,
	TarjaPretaItem,
	TarjaSubmission,
	TarjaTokenView,
	TarjaWordSize
} from './types.ts';

const VALID_SURFACE_COLORS: ReadonlySet<string> = new Set<SurfaceColor>([
	'pink',
	'yellow',
	'blue',
	'teal',
	'orange',
	'lime',
	'tan',
	'cyan',
	'lilac',
	'white'
]);

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;

export const LAP_OPTIONS = [1, 2, 3] as const;
export const DEFAULT_LAPS = 1;

export const SECONDS_OPTIONS = [20, 30, 45, 60] as const;
export const DEFAULT_SECONDS = 30;

export const MIN_CLUE_WORDS = 8;
export const MAX_CLUE_WORDS = 24;

export const DETECTIVE_FIRST_POINTS = 2;
export const DETECTIVE_SECOND_POINTS = 1;
export const CENSOR_FIRST_BASE = 2;
export const CENSOR_SECOND_BASE = 1;
export const OVER_CUT_PENALTY = -1;

/** Quebra a pista em tokens determinísticos. Mesma fonte usada por servidor, UI e validação. */
export function tokenizeClue(clue: string): string[] {
	return clue.trim().split(/\s+/).filter(Boolean);
}

/** Faixa visual da barra de tarja preta (não expõe o número exato de letras da palavra oculta). */
export function wordSizeBucket(word: string): TarjaWordSize {
	const len = word.replace(/[^\p{L}\p{N}]/gu, '').length;
	if (len <= 3) return 'sm';
	if (len <= 7) return 'md';
	return 'lg';
}

/**
 * Valida e ordena os índices censurados enviados por um censor.
 * Exige índices inteiros únicos dentro dos limites, com pelo menos 1 palavra coberta e 1 visível.
 */
export function normalizeHidden(hidden: readonly number[], wordCount: number): number[] | null {
	if (!Number.isSafeInteger(wordCount) || wordCount < 2) return null;
	if (hidden.length < 1 || hidden.length >= wordCount) return null;
	const seen = new Set<number>();
	for (const idx of hidden) {
		if (!Number.isSafeInteger(idx) || idx < 0 || idx >= wordCount || seen.has(idx)) return null;
		seen.add(idx);
	}
	return [...seen].sort((a, b) => a - b);
}

/** Bônus de risco pelo número de palavras visíveis deixadas pelo censor. */
export function riskBonus(visibleCount: number): number {
	if (visibleCount <= 2) return 2;
	if (visibleCount <= 4) return 1;
	return 0;
}

/**
 * Ordena os envios pelo leilão reverso:
 * 1) menos palavras visíveis (mais ousado)
 * 2) envio manual antes de envio automático no fim do tempo
 * 3) ordem de chegada original
 */
export function rankSubmissions(submissions: readonly TarjaSubmission[]): TarjaSubmission[] {
	return submissions
		.map((submission, index) => ({ submission, index }))
		.sort((a, b) => {
			if (a.submission.visibleCount !== b.submission.visibleCount) {
				return a.submission.visibleCount - b.submission.visibleCount;
			}
			if (a.submission.auto !== b.submission.auto) {
				return a.submission.auto ? 1 : -1;
			}
			return a.index - b.index;
		})
		.map((entry) => entry.submission);
}

function sameHidden(a: readonly number[], b: readonly number[]): boolean {
	return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * Seleciona até 2 envios para a cascata: o mais ousado e, se houver, o próximo envio com
 * conjunto de tarjas diferente (evita mostrar exatamente o mesmo texto censurado na 2ª chance).
 */
export function buildCascadeQueue(submissions: readonly TarjaSubmission[]): TarjaSubmission[] {
	const ranked = rankSubmissions(submissions);
	const first = ranked[0];
	if (!first) return [];
	const second = ranked.slice(1).find((sub) => !sameHidden(sub.hidden, first.hidden));
	return second ? [first, second] : [first];
}

/**
 * Monta os tokens de um dossiê.
 * Quando `exposeHidden` é falso (Detetive e espectadores durante `guessing`), palavras ocultas
 * têm `text: null` para impedir vazamento no payload de rede.
 */
export function buildDossierTokens(
	words: readonly string[],
	hidden: readonly number[],
	exposeHidden: boolean
): TarjaTokenView[] {
	const hiddenSet = new Set(hidden);
	return words.map((word, index) => {
		const redacted = hiddenSet.has(index);
		return {
			text: redacted && !exposeHidden ? null : word,
			redacted,
			size: wordSizeBucket(word)
		};
	});
}

export interface AttemptOutcome {
	censorDelta: number;
	detectiveDelta: number;
	superseded: boolean;
}

export interface RoundScoring {
	/** Pontos acumulados por jogador nesta rodada (pode ser negativo em caso de penalidade). */
	deltas: Record<string, number>;
	/** Resultado detalhado de cada tentativa, na mesma ordem de `attempts`. */
	outcomes: AttemptOutcome[];
}

/**
 * Calcula os pontos da rodada como função pura de `attempts`.
 * Aceitar ou recusar uma tentativa na revelação recalcula tudo sem deixar o placar inconsistente.
 */
export function roundPoints(attempts: readonly TarjaAttempt[], detectiveId: string): RoundScoring {
	const deltas: Record<string, number> = {};
	const add = (id: string, amount: number) => {
		if (amount === 0) return;
		deltas[id] = (Object.hasOwn(deltas, id) ? deltas[id]! : 0) + amount;
	};

	const outcomes: AttemptOutcome[] = [];
	let solved = false;

	for (const attempt of attempts) {
		if (solved) {
			// A 1ª tentativa passou a valer (ex.: aceita pela mesa): a 2ª não pontua nem pune.
			outcomes.push({ censorDelta: 0, detectiveDelta: 0, superseded: true });
			continue;
		}
		if (attempt.correct) {
			solved = true;
			const detectiveDelta = attempt.stage === 0 ? DETECTIVE_FIRST_POINTS : DETECTIVE_SECOND_POINTS;
			const base = attempt.stage === 0 ? CENSOR_FIRST_BASE : CENSOR_SECOND_BASE;
			const censorDelta = base + riskBonus(attempt.visibleCount);
			add(detectiveId, detectiveDelta);
			add(attempt.censorId, censorDelta);
			outcomes.push({ censorDelta, detectiveDelta, superseded: false });
		} else {
			const censorDelta = OVER_CUT_PENALTY;
			add(attempt.censorId, censorDelta);
			outcomes.push({ censorDelta, detectiveDelta: 0, superseded: false });
		}
	}

	return { deltas, outcomes };
}

/** Verifica se a frase normalizada contém a resposta normalizada como sequência inteira de palavras. */
function clueContainsTerm(clue: string, term: string): boolean {
	const clueNorm = ` ${normalizeText(clue)} `;
	const termNorm = normalizeText(term);
	if (termNorm === '') return false;
	return clueNorm.includes(` ${termNorm} `);
}

export interface RawTarjaPretaData {
	categories: { id: string; name: string; color: string }[];
	items: TarjaPretaItem[];
}

/** Valida o data.json em tempo de build e nos testes. */
export function validateTarjaPretaData(data: RawTarjaPretaData): TarjaPretaData {
	if (data.categories.length === 0) throw new Error('tarja-preta/data.json: sem categorias.');
	if (data.items.length === 0) throw new Error('tarja-preta/data.json: sem itens.');

	const categoryIds = new Set<string>();
	const categories: TarjaPretaCategory[] = [];
	for (const cat of data.categories) {
		if (!cat.id.trim() || !cat.name.trim()) {
			throw new Error(`tarja-preta/data.json: categoria inválida (${cat.id}).`);
		}
		if (!VALID_SURFACE_COLORS.has(cat.color)) {
			throw new Error(`tarja-preta/data.json: cor de categoria inválida "${cat.color}" em "${cat.id}".`);
		}
		if (hasUnsafeChars(cat.name)) {
			throw new Error(`tarja-preta/data.json: categoria com caracteres inválidos (${cat.id}).`);
		}
		if (categoryIds.has(cat.id)) {
			throw new Error(`tarja-preta/data.json: categoria duplicada "${cat.id}".`);
		}
		categoryIds.add(cat.id);
		categories.push({ id: cat.id, name: cat.name, color: cat.color as SurfaceColor });
	}

	const itemIds = new Set<string>();
	const seenAnswers = new Set<string>();

	for (const item of data.items) {
		if (!item.id.trim()) throw new Error('tarja-preta/data.json: item sem id.');
		if (itemIds.has(item.id)) throw new Error(`tarja-preta/data.json: id duplicado "${item.id}".`);
		itemIds.add(item.id);

		if (!categoryIds.has(item.category)) {
			throw new Error(`tarja-preta/data.json: categoria desconhecida "${item.category}" em "${item.id}".`);
		}

		if (!item.answer.trim() || hasUnsafeChars(item.answer) || item.answer.length > MAX_GUESS_LENGTH) {
			throw new Error(`tarja-preta/data.json: resposta inválida em "${item.id}".`);
		}
		if (hasUnsafeChars(item.clue) || (item.note !== undefined && hasUnsafeChars(item.note))) {
			throw new Error(`tarja-preta/data.json: caracteres de controle em "${item.id}".`);
		}

		const normAnswer = normalizeText(item.answer);
		if (normAnswer === '') throw new Error(`tarja-preta/data.json: resposta vazia em "${item.id}".`);
		if (seenAnswers.has(normAnswer)) {
			throw new Error(`tarja-preta/data.json: resposta duplicada "${item.answer}" (${item.id}).`);
		}
		seenAnswers.add(normAnswer);

		const words = tokenizeClue(item.clue);
		if (words.length < MIN_CLUE_WORDS || words.length > MAX_CLUE_WORDS) {
			throw new Error(
				`tarja-preta/data.json: pista de "${item.id}" tem ${words.length} palavras (esperado ${MIN_CLUE_WORDS}–${MAX_CLUE_WORDS}).`
			);
		}

		if (clueContainsTerm(item.clue, item.answer)) {
			throw new Error(`tarja-preta/data.json: a pista de "${item.id}" contém a própria resposta "${item.answer}".`);
		}

		if (!matchesTarjaAnswer(item.answer, { answer: item.answer })) {
			throw new Error(`tarja-preta/data.json: "${item.id}" não aceita a própria resposta.`);
		}

		const acceptedSoFar: string[] = [];
		for (const alt of item.accept ?? []) {
			if (!alt.trim() || hasUnsafeChars(alt) || alt.length > MAX_GUESS_LENGTH || normalizeText(alt) === '') {
				throw new Error(`tarja-preta/data.json: variante inválida em "${item.id}".`);
			}
			if (clueContainsTerm(item.clue, alt)) {
				throw new Error(`tarja-preta/data.json: a pista de "${item.id}" contém a variante "${alt}".`);
			}
			if (matchesTarjaAnswer(alt, { answer: item.answer, accept: acceptedSoFar })) {
				throw new Error(
					`tarja-preta/data.json: variante redundante "${alt}" em "${item.id}" (já aceita anteriormente).`
				);
			}
			acceptedSoFar.push(alt);
		}
	}

	return { categories, items: data.items };
}
