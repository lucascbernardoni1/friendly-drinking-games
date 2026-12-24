import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '#lib/games/tarja-preta/data.json' with { type: 'json' };
import { matchesTarjaAnswer } from '#lib/games/tarja-preta/match.ts';
import { validateTarjaPretaData } from '#lib/games/tarja-preta/rules.ts';
import type { TarjaPretaData } from '#lib/games/tarja-preta/types.ts';

test('tarja-preta/data.json passa na validação completa sem vazamentos nem variantes redundantes', () => {
	const validated = validateTarjaPretaData(data as TarjaPretaData);
	assert.equal(validated.categories.length, 8);
	assert.equal(validated.items.length, 152);

	// Todas as categorias têm a mesma quantidade de itens e ids ASCII em kebab-case.
	const counts = new Map<string, number>();
	for (const item of validated.items) {
		assert.match(item.id, /^[a-z0-9-]+$/, `id inválido: ${item.id}`);
		assert.equal(matchesTarjaAnswer(item.answer, item), true, `não aceita própria resposta: ${item.id}`);
		counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
	}
	for (const cat of validated.categories) {
		assert.equal(counts.get(cat.id), 19, `categoria ${cat.id} deveria ter 19 itens`);
	}
});

test('validateTarjaPretaData rejeita pista que contém a resposta ou variante redundante', () => {
	const base: TarjaPretaData = {
		categories: [{ id: 'cat', name: 'Teste', color: 'blue' }],
		items: [
			{
				id: 'ok',
				category: 'cat',
				answer: 'Chaves',
				clue: 'Garoto órfão mora num barril numa vila mexicana e sonha com presunto.'
			}
		]
	};
	assert.doesNotThrow(() => validateTarjaPretaData(base));

	assert.throws(
		() =>
			validateTarjaPretaData({
				...base,
				items: [
					{
						id: 'spoiler',
						category: 'cat',
						answer: 'Chaves',
						clue: 'O personagem Chaves mora num barril numa vila mexicana com amigos.'
					}
				]
			}),
		/contém a própria resposta/
	);

	assert.throws(
		() =>
			validateTarjaPretaData({
				...base,
				items: [
					{
						id: 'redundante',
						category: 'cat',
						answer: 'Chaves',
						accept: ['chaves'],
						clue: 'Garoto órfão mora num barril numa vila mexicana e sonha com presunto.'
					}
				]
			}),
		/variante redundante/
	);

	assert.throws(
		() =>
			validateTarjaPretaData({
				categories: [{ id: 'cat', name: 'Teste', color: 'neon-invalido' }],
				items: base.items
			}),
		/cor de categoria inválida/
	);

	assert.throws(
		() =>
			validateTarjaPretaData({
				...base,
				items: [
					{
						id: 'pontuacao',
						category: 'cat',
						answer: 'Chaves',
						accept: ['!!!'],
						clue: 'Garoto órfão mora num barril numa vila mexicana e sonha com presunto.'
					}
				]
			}),
		/variante inválida/
	);

	assert.throws(
		() =>
			validateTarjaPretaData({
				...base,
				items: [
					{
						id: 'redundante-mutua',
						category: 'cat',
						answer: 'Chaves',
						accept: ['El Chavo', 'el chavo!'],
						clue: 'Garoto órfão mora num barril numa vila mexicana e sonha com presunto.'
					}
				]
			}),
		/variante redundante/
	);
});
