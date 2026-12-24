// Regras puras do Sintonia: faixas de pontuação, sorteio sem repetição, placar e layout dos pinos.
// Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import { parseCategoryTheme, type CategoryTheme } from '#lib/categorias/temas.ts';
import type { ScoreEntry } from '#lib/types.ts';
import { randomInt, type Rng } from '#lib/utils/random.ts';
import type {
	GuessPoints,
	SintoniaCategory,
	SintoniaData,
	SintoniaGuessEntry,
	SintoniaPlayer,
	SintoniaRawData,
	SintoniaRoundResult,
	SintoniaSpectrum
} from './types.ts';

export const MIN_VALUE = 0;
export const MAX_VALUE = 100;
/** O alvo fica entre 4 e 96 para a faixa central (±4) nunca cortar nas pontas. */
export const MIN_TARGET = 4;
export const MAX_TARGET = 96;
export const DEFAULT_GUESS = 50;

/** Raios (em pontos da escala 0–100) das três faixas ao redor do alvo. */
export const BAND_4 = 4;
export const BAND_3 = 10;
export const BAND_2 = 16;

export const MIN_LAPS = 1;
export const MAX_LAPS = 3;
export const DEFAULT_LAPS = 1;

export const MAX_POLE_LENGTH = 28;
export const MAX_CLUE_LENGTH = 60;

export function clampGuess(value: number): number {
	return Math.min(MAX_VALUE, Math.max(MIN_VALUE, Math.round(value)));
}

/** Dica da guia como vai pra tela: um espaço entre palavras, sem sobra nas pontas, até o limite. */
export function cleanClue(raw: string): string {
	return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CLUE_LENGTH).trim();
}

export function randomTarget(rng: Rng): number {
	return MIN_TARGET + randomInt(MAX_TARGET - MIN_TARGET + 1, rng);
}

/** Pontos de um chute (0–100) em relação ao alvo: 4 no centro, 3 perto, 2 na borda, 0 fora. */
export function pointsForGuess(guess: number, target: number): GuessPoints {
	const d = Math.abs(guess - target);
	if (d <= BAND_4) return 4;
	if (d <= BAND_3) return 3;
	if (d <= BAND_2) return 2;
	return 0;
}

/** Início e fim (0–100) de uma faixa de raio `radius` ao redor do alvo, presa dentro da barra. */
export function bandRange(target: number, radius: number): { start: number; end: number } {
	return {
		start: Math.max(MIN_VALUE, target - radius),
		end: Math.min(MAX_VALUE, target + radius)
	};
}

/** Pontos da guia: média arredondada dos chutes enviados (0 se ninguém chutou ou se a guia saiu). */
export function guidePointsFor(entries: readonly SintoniaGuessEntry[], guideLeft: boolean): number {
	if (guideLeft) return 0;
	const submitted = entries.filter((e) => e.guess !== null);
	if (submitted.length === 0) return 0;
	const total = submitted.reduce((sum, e) => sum + e.points, 0);
	return Math.round(total / submitted.length);
}

export function buildRoundResult(
	guide: Pick<SintoniaPlayer, 'id' | 'name' | 'left'>,
	guessers: readonly Pick<SintoniaPlayer, 'id' | 'name'>[],
	guesses: Readonly<Record<string, number>>,
	target: number
): SintoniaRoundResult {
	const entries: SintoniaGuessEntry[] = guessers.map((p) => {
		const guess = guesses[p.id];
		if (guess === undefined) {
			return { id: p.id, name: p.name, guess: null, distance: null, points: 0 };
		}
		return {
			id: p.id,
			name: p.name,
			guess,
			distance: Math.abs(guess - target),
			points: pointsForGuess(guess, target)
		};
	});
	// Mais perto primeiro; empate mantém a ordem da sala; quem não chutou vai pro fim.
	entries.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
	return {
		target,
		guideId: guide.id,
		guideName: guide.name,
		guidePoints: guidePointsFor(entries, guide.left),
		guideLeft: guide.left,
		entries
	};
}

export interface DrawnSpectrum {
	spectrum: SintoniaSpectrum;
	used: string[];
	lastCategory: string;
	restarted: boolean;
}

/**
 * Sorteia um espectro sem repetir os de `used`, evitando a mesma categoria da rodada anterior
 * quando houver opção. Se todos já saíram, recomeça o baralho.
 */
export function drawSpectrum(
	spectra: readonly SintoniaSpectrum[],
	used: readonly string[],
	lastCategory: string | null,
	rng: Rng
): DrawnSpectrum {
	if (spectra.length === 0) throw new Error('Sintonia: nenhum espectro para sortear.');
	const usedSet = new Set(used);
	let pool = spectra.filter((s) => !usedSet.has(s.id));
	let nextUsed = [...used];
	let restarted = false;

	if (pool.length === 0) {
		pool = [...spectra];
		nextUsed = [];
		restarted = used.length > 0;
	}

	const otherCategory = lastCategory ? pool.filter((s) => s.category !== lastCategory) : pool;
	const candidates = otherCategory.length > 0 ? otherCategory : pool;
	const spectrum = candidates[randomInt(candidates.length, rng)]!;
	nextUsed.push(spectrum.id);

	return {
		spectrum,
		used: nextUsed,
		lastCategory: spectrum.category,
		restarted
	};
}

/** Frase curta para o desempenho de um chute na revelação. */
export function verdictLabel(points: GuessPoints, guess: number | null): string {
	if (guess === null) return 'Não chutou';
	switch (points) {
		case 4:
			return 'Na mosca!';
		case 3:
			return 'Quase lá!';
		case 2:
			return 'Raspando!';
		default:
			return 'Passou longe';
	}
}

export interface RevealPin {
	id: string;
	name: string;
	/** Ordem no ranking da rodada (1 = mais perto), igual à lista logo abaixo da barra. */
	rank: number;
	guess: number;
	points: GuessPoints;
	/** Nível vertical acima da barra (0 = mais baixo), evitando bolinhas encavaladas. */
	tier: number;
}

/** Distância mínima (na escala 0–100) entre dois pinos no mesmo nível horizontal. */
const PIN_GAP = 10;

/**
 * Posiciona os pinos na barra de revelação sem sobreposição: percorre da esquerda pra direita
 * e joga no menor nível livre (0, 1, 2…).
 */
export function layoutPins(entries: readonly SintoniaGuessEntry[]): { pins: RevealPin[]; tiers: number } {
	const ranked = entries
		.map((entry, index) => ({ entry, rank: index + 1 }))
		.filter((item): item is { entry: SintoniaGuessEntry & { guess: number }; rank: number } => item.entry.guess !== null);

	if (ranked.length === 0) return { pins: [], tiers: 0 };

	const byPosition = [...ranked].sort((a, b) => a.entry.guess - b.entry.guess || a.rank - b.rank);
	const tierLast: number[] = [];
	const pins: RevealPin[] = [];

	for (const { entry, rank } of byPosition) {
		let tier = tierLast.findIndex((last) => entry.guess - last >= PIN_GAP);
		if (tier === -1) {
			tier = tierLast.length;
			tierLast.push(entry.guess);
		} else {
			tierLast[tier] = entry.guess;
		}
		pins.push({
			id: entry.id,
			name: entry.name,
			rank,
			guess: entry.guess,
			points: entry.points,
			tier
		});
	}

	return { pins, tiers: tierLast.length };
}

export function scoreEntries(players: readonly SintoniaPlayer[]): ScoreEntry[] {
	return players.map((p) => ({ name: p.name, score: p.score }));
}

export function formatLaps(laps: number): string {
	return laps === 1 ? '1 volta' : `${laps} voltas`;
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateSintoniaData(data: SintoniaRawData): SintoniaData {
	if (data.categories.length === 0) throw new Error('sintonia/data.json: nenhuma categoria.');
	if (data.spectra.length === 0) throw new Error('sintonia/data.json: nenhum espectro.');

	const categories: SintoniaCategory[] = [];
	const usedThemes = new Set<CategoryTheme>();
	for (const cat of data.categories) {
		const where = `sintonia/data.json: categoria "${cat.id}"`;
		if (!KEBAB_CASE.test(cat.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (categories.some((other) => other.id === cat.id)) throw new Error(`${where} está repetida.`);
		if (cat.name.trim() === '') throw new Error(`${where} está sem nome.`);
		categories.push({ id: cat.id, name: cat.name, theme: parseCategoryTheme(cat.theme, where, usedThemes) });
	}

	const categoryIds = new Set(categories.map((c) => c.id));
	const seenIds = new Set<string>();
	const seenPairs = new Set<string>();
	data.spectra.forEach((s, i) => {
		const where = `sintonia/data.json: espectro ${i + 1} ("${s.id}")`;
		if (!KEBAB_CASE.test(s.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (seenIds.has(s.id)) throw new Error(`${where} tem id repetido.`);
		seenIds.add(s.id);

		if (!categoryIds.has(s.category)) {
			throw new Error(`${where} usa categoria desconhecida "${s.category}".`);
		}

		const left = s.left.trim();
		const right = s.right.trim();
		if (left === '' || right === '') throw new Error(`${where} tem ponta vazia.`);
		if (left.toLowerCase() === right.toLowerCase()) throw new Error(`${where} tem as duas pontas iguais.`);
		if (left.length > MAX_POLE_LENGTH || right.length > MAX_POLE_LENGTH) {
			throw new Error(`${where} passa de ${MAX_POLE_LENGTH} caracteres numa ponta.`);
		}

		const pairKey = [left.toLowerCase(), right.toLowerCase()].sort().join('|');
		if (seenPairs.has(pairKey)) throw new Error(`${where} repete os extremos.`);
		seenPairs.add(pairKey);
	});

	for (const c of categories) {
		if (!data.spectra.some((s) => s.category === c.id)) {
			throw new Error(`sintonia/data.json: categoria "${c.id}" não tem nenhum espectro.`);
		}
	}

	return { categories, spectra: data.spectra };
}
