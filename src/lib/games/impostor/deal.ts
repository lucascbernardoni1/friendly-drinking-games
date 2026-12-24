// Sorteio puro, sem import do data.json: dá para testar direto no Node e trocar o
// gerador por um com semente num futuro modo "cada um no seu celular".
import { randomInt, type Rng } from '#lib/utils/random.ts';
import type { Deal, ImpostorPair, OrientedPair } from './types.ts';

/** Mínimo de pessoas recebendo palavra: o impostor e mais duas com a real. */
export const MIN_RECEIVERS = 3;

/** Tamanho máximo de cada palavra (aparece em fonte gigante). */
export const MAX_WORD_LENGTH = 32;

function normalize(word: string): string {
	return word.trim().toLocaleLowerCase();
}

/** Mesma palavra ignorando maiúsculas e espaços nas pontas ("Messi" = " messi "). */
export function sameWord(a: string, b: string): boolean {
	return normalize(a) === normalize(b);
}

/** Chave do par independente da ordem e de maiúsculas: Messi/CR7 = cr7/messi. */
export function pairKey(a: string, b: string): string {
	return [a, b]
		.map((word) => word.trim().toLocaleLowerCase())
		.sort()
		.join('\u0000');
}

/**
 * Par escrito à mão: sem espaços nas pontas, não vazio, dentro do limite e com palavras diferentes.
 * Com `fake` null (o impostor sabe), vale só a palavra da galera.
 */
export function cleanCustomPair(real: string, fake: string | null): OrientedPair | null {
	const pair = { real: real.trim(), fake: fake === null ? null : fake.trim() };
	const valid =
		pair.real !== '' &&
		pair.real.length <= MAX_WORD_LENGTH &&
		(pair.fake === null ||
			(pair.fake !== '' && pair.fake.length <= MAX_WORD_LENGTH && !sameWord(pair.real, pair.fake)));
	return valid ? pair : null;
}

/**
 * Sorteia um par ainda não usado (`used` são chaves de `pairKey`). Quando todos já saíram, recomeça.
 * Devolve o par e a lista de usados já com ele.
 */
export function drawPair(
	pairs: readonly ImpostorPair[],
	used: readonly string[],
	rng: Rng = Math.random
): { pair: ImpostorPair; used: string[] } {
	if (pairs.length === 0) throw new Error('Impostor: nenhum par para sortear.');
	const seen = new Set(used);
	let pool = pairs.filter((p) => !seen.has(pairKey(p.a, p.b)));
	let base: readonly string[] = used;
	if (pool.length === 0) {
		pool = [...pairs];
		base = [];
	}
	const pair = pool[randomInt(pool.length, rng)] as ImpostorPair;
	return { pair, used: [...base, pairKey(pair.a, pair.b)] };
}

/** Cara ou coroa: qual palavra do par é a real nesta rodada. */
export function orientPair(pair: Pick<ImpostorPair, 'a' | 'b'>, rng: Rng = Math.random): OrientedPair {
	return rng() < 0.5 ? { real: pair.a, fake: pair.b } : { real: pair.b, fake: pair.a };
}

export interface DealInput {
	/** Só quem recebe palavra (sem quem ficou de fora), na ordem de passar o celular. */
	players: readonly string[];
	real: string;
	/** null = o impostor sabe que é o impostor e fica sem palavra. */
	fake: string | null;
	/** Escolhido pela pessoa de fora. Sem ele, sorteia. */
	impostor?: string;
}

export function dealRound(input: DealInput, rng: Rng = Math.random): Deal {
	const { players, real, fake } = input;
	if (players.length < MIN_RECEIVERS) {
		throw new Error(`Impostor: precisa de pelo menos ${MIN_RECEIVERS} pessoas recebendo palavra.`);
	}
	if (fake !== null && sameWord(real, fake)) throw new Error('Impostor: as duas palavras do par são iguais.');
	if (input.impostor !== undefined && !players.includes(input.impostor)) {
		throw new Error(`Impostor: "${input.impostor}" não está entre quem recebe palavra.`);
	}

	const impostor = input.impostor ?? (players[randomInt(players.length, rng)] as string);
	// Sorteio separado: quem começa não pode ter relação com quem é o impostor.
	const starter = players[randomInt(players.length, rng)] as string;

	return {
		real,
		fake,
		impostor,
		starter,
		hands: players.map((name) => ({ name, word: name === impostor ? fake : real }))
	};
}
