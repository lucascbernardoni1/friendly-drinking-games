import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanAnswer, roundPoints, validateVaiNaOndaData } from '#lib/games/vai-na-onda/rules.ts';
import type { VaiNaOndaRawData } from '#lib/games/vai-na-onda/types.ts';

test('roundPoints: 1 ponto por pessoa que escreveu igual; sozinho ou sem grupo, zero', () => {
	const points = roundPoints([
		{ id: 'a', group: 'g-a' },
		{ id: 'b', group: 'g-a' },
		{ id: 'c', group: 'g-a' },
		{ id: 'd', group: 'g-d' },
		{ id: 'e', group: 'g-d' },
		{ id: 'f', group: 'g-f' },
		{ id: 'g', group: null }
	]);
	assert.deepEqual(points, { a: 2, b: 2, c: 2, d: 1, e: 1, f: 0, g: 0 });
});

test('cleanAnswer: uma linha, sem espaço sobrando, até 40 letras', () => {
	assert.equal(cleanAnswer('  muito   espaço \n aqui '), 'muito espaço aqui');
	assert.equal(cleanAnswer('x'.repeat(50)).length, 40);
});

const raw = (patch: Partial<VaiNaOndaRawData> = {}): VaiNaOndaRawData => ({
	categories: [{ id: 'comida', name: 'Comida', theme: 'comida' }],
	prompts: [
		{ id: 'fruta-vermelha', category: 'comida', text: 'Uma fruta vermelha' },
		{ id: 'sabor-de-pizza', category: 'comida', text: 'Um sabor de pizza' }
	],
	...patch
});

test('validateVaiNaOndaData: aceita o formato certo', () => {
	assert.equal(validateVaiNaOndaData(raw()).prompts.length, 2);
});

test('validateVaiNaOndaData: recusa o que o tipo não pega', () => {
	const bad: [string, VaiNaOndaRawData][] = [
		['sem perguntas', raw({ prompts: [] })],
		['id repetido', raw({ prompts: [raw().prompts[0]!, { ...raw().prompts[1]!, id: 'fruta-vermelha' }] })],
		['texto repetido', raw({ prompts: [raw().prompts[0]!, { ...raw().prompts[1]!, text: 'uma fruta vermelha!' }] })],
		['categoria desconhecida', raw({ prompts: [{ ...raw().prompts[0]!, category: 'bichos' }] })],
		['categoria sem pergunta', raw({ categories: [...raw().categories, { id: 'casa', name: 'Casa', theme: 'casa' }] })],
		['tema desconhecido', raw({ categories: [{ id: 'comida', name: 'Comida', theme: 'neon' }] })],
		['id fora do kebab-case', raw({ prompts: [{ ...raw().prompts[0]!, id: 'Fruta Vermelha' }] })]
	];
	for (const [why, data] of bad) assert.throws(() => validateVaiNaOndaData(data), undefined, why);
});
