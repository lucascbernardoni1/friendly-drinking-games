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

/** Cara ou coroa: qual palavra do par é a real nesta rodada. */
export function orientPair(pair: Pick<ImpostorPair, 'a' | 'b'>, rng: Rng = Math.random): OrientedPair {
	return rng() < 0.5 ? { real: pair.a, fake: pair.b } : { real: pair.b, fake: pair.a };
}

export interface DealInput {
	/** Só quem recebe palavra (sem quem ficou de fora), na ordem de passar o celular. */
	players: readonly string[];
	real: string;
	fake: string;
	/** Escolhido pela pessoa de fora. Sem ele, sorteia. */
	impostor?: string;
}

export function dealRound(input: DealInput, rng: Rng = Math.random): Deal {
	const { players, real, fake } = input;
	if (players.length < MIN_RECEIVERS) {
		throw new Error(`Impostor: precisa de pelo menos ${MIN_RECEIVERS} pessoas recebendo palavra.`);
	}
	if (sameWord(real, fake)) throw new Error('Impostor: as duas palavras do par são iguais.');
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
