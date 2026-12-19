import assert from 'node:assert/strict';
import { test } from 'node:test';
import rawData from '#lib/games/quem-da-roda/data.json' with { type: 'json' };
import {
	buildRoundResult,
	drawPrompt,
	isLevelFilter,
	levelLabel,
	scoreEntries,
	validateQuemDaRodaData
} from '#lib/games/quem-da-roda/rules.ts';
import type { QuemDaRodaPrompt } from '#lib/games/quem-da-roda/types.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

test('data.json do Quem da roda? passa pela validação e tem os dois climas', () => {
	const data = validateQuemDaRodaData(rawData);
	assert.ok(data.prompts.length >= 90);
	assert.ok(data.prompts.filter((p) => p.level === 'leve').length >= 40);
	assert.ok(data.prompts.filter((p) => p.level === 'picante').length >= 40);
});

test('buildRoundResult: quem vota fora da maioria perde 1 vida; maioria escapa', () => {
	const players = [
		{ id: 'a', name: 'Ana', lives: 3, left: false },
		{ id: 'b', name: 'Beto', lives: 3, left: false },
		{ id: 'c', name: 'Caio', lives: 3, left: false },
		{ id: 'd', name: 'Dani', lives: 3, left: false }
	];
	const res = buildRoundResult(players, { a: 'c', b: 'c', c: 'c', d: 'b' });
	assert.deepEqual(res.majorityTargetIds, ['c']);
	assert.deepEqual(res.losers, ['d']);
	assert.equal(res.tallies[0]?.targetId, 'c');
	assert.equal(res.tallies[0]?.isMajority, true);
	assert.deepEqual(res.tallies[0]?.voterIds, ['a', 'b', 'c']);
	assert.equal(res.tallies[1]?.targetId, 'b');
	assert.equal(res.tallies[1]?.isMajority, false);
});

test('buildRoundResult: empate no topo salva quem votou em qualquer um dos empatados', () => {
	const players = [
		{ id: 'a', name: 'Ana', lives: 3, left: false },
		{ id: 'b', name: 'Beto', lives: 3, left: false },
		{ id: 'c', name: 'Caio', lives: 3, left: false },
		{ id: 'd', name: 'Dani', lives: 3, left: false },
		{ id: 'e', name: 'Edu', lives: 3, left: false }
	];
	// 2 em C, 2 em A, 1 em B -> só Edu perde
	const res = buildRoundResult(players, { a: 'c', b: 'c', c: 'a', d: 'a', e: 'b' });
	assert.deepEqual([...res.majorityTargetIds].sort(), ['a', 'c']);
	assert.deepEqual(res.losers, ['e']);

	// 1-1-1-1-1 (empate geral) -> ninguém perde
	const tie = buildRoundResult(players, { a: 'b', b: 'c', c: 'd', d: 'e', e: 'a' });
	assert.deepEqual(tie.losers, []);
});

test('buildRoundResult: eliminado vota como júri (desempata 1x1) e nunca entra em losers', () => {
	const players = [
		{ id: 'a', name: 'Ana', lives: 1, left: false },
		{ id: 'b', name: 'Beto', lives: 1, left: false },
		{ id: 'c', name: 'Caio', lives: 0, left: false } // júri!
	];
	// Ana e Caio (júri) votam em Beto; Beto vota em Ana -> Beto perde a última vida!
	const res = buildRoundResult(players, { a: 'b', b: 'a', c: 'b' });
	assert.deepEqual(res.majorityTargetIds, ['b']);
	assert.deepEqual(res.losers, ['b']);

	// Se TODOS os vivos erram a maioria do júri ao mesmo tempo, ninguém perde (impede acabar sem vencedor)
	const four = [
		{ id: 'a', name: 'Ana', lives: 1, left: false },
		{ id: 'b', name: 'Beto', lives: 1, left: false },
		{ id: 'c', name: 'Caio', lives: 0, left: false },
		{ id: 'd', name: 'Dani', lives: 0, left: false }
	];
	const bothMiss = buildRoundResult(four, { a: 'd', b: 'a', c: 'c', d: 'c' });
	assert.deepEqual(bothMiss.majorityTargetIds, ['c']);
	assert.deepEqual(bothMiss.losers, []);
});

test('buildRoundResult: quem não votou entra em missing e perde vida (exceto se ninguém votou)', () => {
	const players = [
		{ id: 'a', name: 'Ana', lives: 3, left: false },
		{ id: 'b', name: 'Beto', lives: 3, left: false },
		{ id: 'c', name: 'Caio', lives: 3, left: false }
	];
	const partial = buildRoundResult(players, { a: 'b', b: 'c' });
	assert.deepEqual(partial.missingIds, ['c']);
	assert.deepEqual(partial.losers, ['c']);

	const empty = buildRoundResult(players, {});
	assert.deepEqual(empty.losers, []);
	assert.deepEqual(empty.missingIds, ['a', 'b', 'c']);
});

test('drawPrompt respeita o filtro de clima e só reinicia o filtro esgotado', () => {
	const prompts: QuemDaRodaPrompt[] = [
		{ id: 'l1', level: 'leve', text: 'Leve 1?' },
		{ id: 'l2', level: 'leve', text: 'Leve 2?' },
		{ id: 'p1', level: 'picante', text: 'Picante 1?' }
	];
	const rng = createSeededRng(4);

	const r1 = drawPrompt(prompts, 'leve', ['p1'], rng);
	assert.equal(r1.prompt.level, 'leve');
	assert.equal(r1.restarted, false);

	const r2 = drawPrompt(prompts, 'leve', r1.used, rng);
	assert.equal(r2.prompt.level, 'leve');
	assert.notEqual(r2.prompt.id, r1.prompt.id);
	assert.equal(r2.restarted, false);

	// Esgotou só 'leve': recomeça preservando 'p1' em used
	const r3 = drawPrompt(prompts, 'leve', r2.used, rng);
	assert.equal(r3.restarted, true);
	assert.equal(r3.prompt.level, 'leve');
	assert.ok(r3.used.includes('p1'));
});

test('scoreEntries, isLevelFilter e levelLabel', () => {
	assert.deepEqual(
		scoreEntries([
			{ id: 'a', name: 'Ana', lives: 2, eliminatedRound: null, left: false },
			{ id: 'b', name: 'Beto', lives: 0, eliminatedRound: 3, left: false }
		]),
		[
			{ name: 'Ana', score: 1002 },
			{ name: 'Beto', score: 3 }
		]
	);
	assert.equal(isLevelFilter('tudo'), true);
	assert.equal(isLevelFilter('leve'), true);
	assert.equal(isLevelFilter('picante'), true);
	assert.equal(isLevelFilter('outro'), false);
	assert.equal(levelLabel('leve'), 'De boa');
	assert.equal(levelLabel('picante'), 'Picante');
	assert.equal(levelLabel('tudo'), 'Tudo');
});
