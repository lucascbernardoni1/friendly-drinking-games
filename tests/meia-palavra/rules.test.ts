import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanAnswer, roundPoints, validateMeiaPalavraData } from '#lib/games/meia-palavra/rules.ts';
import type { MeiaPalavraAnswer, MeiaPalavraRawData } from '#lib/games/meia-palavra/types.ts';

const answer = (id: string, correct: boolean, onTime = true): MeiaPalavraAnswer => ({
	id,
	text: id,
	onTime,
	matched: correct,
	correct
});

test('cleanAnswer: junta espaços e corta em 80', () => {
	assert.equal(cleanAnswer('  a   b \n'), 'a b');
	assert.equal(cleanAnswer('x'.repeat(100)).length, 80);
	assert.equal(cleanAnswer('   '), '');
});

test('roundPoints: 2 por acerto e 1 extra para o primeiro que acertou', () => {
	const { points, first } = roundPoints([answer('rui', false), answer('leo', true), answer('bia', true)]);
	assert.deepEqual(points, { rui: 0, leo: 3, bia: 2 });
	assert.equal(first, 'leo');
});

test('roundPoints: resposta do fim do tempo não leva o extra, mesmo chegando antes', () => {
	const { points, first } = roundPoints([answer('rui', true, false), answer('leo', true)]);
	assert.deepEqual(points, { rui: 2, leo: 3 });
	assert.equal(first, 'leo');
});

test('roundPoints: sem acerto a tempo, ninguém leva o extra', () => {
	assert.deepEqual(roundPoints([]), { points: {}, first: null });
	assert.deepEqual(roundPoints([answer('rui', true, false)]), { points: { rui: 2 }, first: null });
});

test('roundPoints: recusar o primeiro passa o extra ao próximo', () => {
	const refused = { ...answer('leo', true), correct: false };
	assert.deepEqual(roundPoints([refused, answer('bia', true)]).points, { leo: 0, bia: 3 });
});

const valid: MeiaPalavraRawData = {
	categories: [
		{ id: 'ditados', name: 'Ditado popular', theme: 'letras' },
		{ id: 'filmes', name: 'Filmes e séries', theme: 'cinema' }
	],
	phrases: [
		{ id: 'ferreiro', category: 'ditados', start: 'Casa de ferreiro,', answer: 'espeto de pau' },
		{ id: 'luke', category: 'filmes', start: 'Luke, eu', answer: 'sou o seu pai', source: 'Star Wars' }
	]
};
const withPhrase = (patch: object): MeiaPalavraRawData => ({
	...valid,
	phrases: [valid.phrases[0]!, { ...valid.phrases[1]!, ...patch }]
});

test('validateMeiaPalavraData: aceita o que está certo', () => {
	assert.deepEqual(validateMeiaPalavraData(valid), valid);
});

test('validateMeiaPalavraData: recusa frase com defeito', () => {
	const bad: [string, MeiaPalavraRawData][] = [
		['id repetido', withPhrase({ id: 'ferreiro' })],
		['id fora do formato', withPhrase({ id: 'Luke Pai' })],
		['categoria desconhecida', withPhrase({ category: 'nada' })],
		['começo repetido', withPhrase({ start: 'CASA de ferreiro' })],
		['começo que contém a resposta', withPhrase({ start: 'Luke, sou o seu pai, eu' })],
		['resposta vazia', withPhrase({ answer: ' ' })],
		['resposta comprida', withPhrase({ answer: 'x'.repeat(81) })],
		['variante que já valeria', withPhrase({ accept: ['sou seu pai'] })],
		['origem vazia', withPhrase({ source: '' })],
		['categoria sem frase', { ...valid, phrases: [valid.phrases[0]!] }],
		['tema desconhecido', { ...valid, categories: [{ ...valid.categories[0]!, theme: 'neon' }, valid.categories[1]!] }],
		['tema repetido', { ...valid, categories: [{ ...valid.categories[0]!, theme: 'cinema' }, valid.categories[1]!] }]
	];
	for (const [why, data] of bad) assert.throws(() => validateMeiaPalavraData(data), /meia-palavra/, why);
});
