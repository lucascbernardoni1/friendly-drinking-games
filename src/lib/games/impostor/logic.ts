import rawData from './data.json';
import { MAX_WORD_LENGTH, sameWord } from './deal.ts';
import type { ImpostorData } from './types.ts';

/** Chave do par independente da ordem e de maiúsculas: Messi/CR7 = cr7/messi. */
function pairKey(a: string, b: string): string {
	return [a, b]
		.map((word) => word.trim().toLocaleLowerCase())
		.sort()
		.join('\u0000');
}

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateImpostorData(data: ImpostorData): ImpostorData {
	if (data.pairs.length === 0) throw new Error('impostor/data.json: nenhum par.');
	const seen = new Set<string>();
	data.pairs.forEach((pair, i) => {
		const where = `impostor/data.json: par ${i + 1} ("${pair.a} / ${pair.b}")`;
		if (pair.a.trim() === '' || pair.b.trim() === '') throw new Error(`${where} tem palavra vazia.`);
		if (pair.category.trim() === '') throw new Error(`${where} está sem categoria.`);
		if (sameWord(pair.a, pair.b)) throw new Error(`${where} tem as duas palavras iguais.`);
		if (pair.a.length > MAX_WORD_LENGTH || pair.b.length > MAX_WORD_LENGTH) {
			throw new Error(`${where} tem palavra com mais de ${MAX_WORD_LENGTH} caracteres.`);
		}
		const key = pairKey(pair.a, pair.b);
		if (seen.has(key)) throw new Error(`${where} está repetido.`);
		seen.add(key);
	});
	return data;
}

export const impostorData = validateImpostorData(rawData);
