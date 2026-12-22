import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanGuess, hasUnsafeChars, matchesTarjaAnswer, MAX_GUESS_LENGTH } from '#lib/games/tarja-preta/match.ts';

test('cleanGuess remove caracteres de controle/invisíveis/BiDi, normaliza espaços e limita tamanho', () => {
	assert.equal(cleanGuess('  Chaves\u202E\t\n  '), 'Chaves');
	assert.equal(cleanGuess('\u0000\u2066   \u001F'), '');
	assert.equal(cleanGuess('\u200B\u200C\u200D\u200E\u200F\u061C\uFEFF'), '');
	assert.equal(cleanGuess('a'.repeat(120)).length, MAX_GUESS_LENGTH);
	assert.equal(hasUnsafeChars('normal'), false);
	assert.equal(hasUnsafeChars('com\u202Ebidi'), true);
	assert.equal(hasUnsafeChars('com\u200Bzwsp'), true);
	// Chamada repetida confirma ausência de estado residual de RegExp (/g).
	assert.equal(hasUnsafeChars('com\u202Ebidi'), true);
});

test('matchesTarjaAnswer perdoa acento, maiúscula, artigo e pequeno erro de digitação', () => {
	const auto = { answer: 'O Auto da Compadecida' };
	assert.equal(matchesTarjaAnswer('auto da compadecida', auto), true);
	assert.equal(matchesTarjaAnswer('O auto da compadesida', auto), true);
	assert.equal(matchesTarjaAnswer('Auto da Compadecida!', auto), true);
	assert.equal(matchesTarjaAnswer('Cidade de Deus', auto), false);

	const chaves = { answer: 'Chaves', accept: ['El Chavo'] };
	assert.equal(matchesTarjaAnswer('chaves', chaves), true);
	assert.equal(matchesTarjaAnswer('chave', chaves), true); // tamanho 6 → 1 letra perdoada
	assert.equal(matchesTarjaAnswer('el chavo', chaves), true);
	assert.equal(matchesTarjaAnswer('kiko', chaves), false);

	const pix = { answer: 'Pix' };
	assert.equal(matchesTarjaAnswer('pix', pix), true);
	assert.equal(matchesTarjaAnswer('piz', pix), false); // tamanho ≤ 4 → 0 letras perdoadas
	assert.equal(matchesTarjaAnswer('', pix), false);
	assert.equal(matchesTarjaAnswer('   \u202E  ', pix), false);
});

test('matchesTarjaAnswer iguala formas faladas e artigos sem aceitar respostas erradas', () => {
	const item = { answer: 'Pão de queijo' };
	assert.equal(matchesTarjaAnswer('pao de queijo', item), true);
	assert.equal(matchesTarjaAnswer('o pao de quejo', item), true);
	assert.equal(matchesTarjaAnswer('pao de alho', item), false);
});
