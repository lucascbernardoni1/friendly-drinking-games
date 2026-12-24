import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCaoModule } from '#lib/games/cao/module.ts';
import type { CaoAction, CaoData, CaoState } from '#lib/games/cao/types.ts';
import type { Viewer } from '#lib/sala/module.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

const data: CaoData = {
	categories: [
		{ id: 'c1', name: 'Animais', theme: 'animais' },
		{ id: 'c2', name: 'Bizarro', theme: 'bizarro' }
	],
	prompts: [
		{
			id: 'p1',
			category: 'c1',
			prompt: 'Fato um ____.',
			answer: 'SegredoX',
			aliases: ['segredinho'],
			note: 'Explicação secreta um.'
		},
		{
			id: 'p2',
			category: 'c2',
			prompt: 'Fato dois ____.',
			answer: 'SegredoY',
			note: 'Explicação secreta dois.'
		},
		{
			id: 'p3',
			category: 'c1',
			prompt: 'Fato três ____.',
			answer: 'SegredoZ'
		}
	]
};

const mod = createCaoModule(data);
const ctx = (seed = 7) => ({ rng: createSeededRng(seed), now: 0 });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(ids: string[], rounds = 5, seed = 7): CaoState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ rounds },
		{ ...ctx(seed), carry: undefined }
	);
}

type Move =
	| { type: 'bluff'; text: string }
	| { type: 'open-vote' }
	| { type: 'skip' }
	| { type: 'vote'; optionId: string }
	| { type: 'reveal' }
	| { type: 'next' };

const onTurn = (s: CaoState, move: Move): CaoAction => ({ ...move, turn: s.turn });

function act(s: CaoState, by: Viewer, move: Move, seed = 7): CaoState {
	const r = mod.act(s, by, onTurn(s, move), ctx(seed));
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)} (${r.ok ? '' : r.reason})`);
	return r.state;
}

const refused = (s: CaoState, by: Viewer, move: Move) =>
	assert.equal(mod.act(s, by, onTurn(s, move), ctx()).ok, false, JSON.stringify(move));

function currentAnswer(s: CaoState): string {
	return data.prompts.find((p) => p.id === s.promptId)!.answer;
}

test('start: inicia em writing, rodada 1, sem vazar resposta ou nota', () => {
	const s = start(['a', 'b', 'c'], 5);
	assert.equal(s.phase, 'writing');
	assert.equal(s.round, 1);
	assert.equal(s.totalRounds, 5);

	const v = mod.view(s, host('a'));
	const json = JSON.stringify(v);
	assert.ok(!json.includes(currentAnswer(s)), 'resposta vazou em writing');
	assert.ok(!json.includes('Explicação secreta'), 'nota vazou em writing');
	assert.equal(v.myBluff, null);
	assert.equal(v.myNotice, null);
	assert.deepEqual(v.options, []);
});

test('bluff igual à verdade ou alias é recusado com aviso só para o próprio jogador', () => {
	let s = start(['a', 'b', 'c']);
	// Força p1 para testar alias também.
	s = { ...s, promptId: 'p1' };

	s = act(s, guest('a'), { type: 'bluff', text: 'segredox.' });
	assert.equal(s.phase, 'writing');
	assert.equal(Object.hasOwn(s.bluffs, 'a'), false);
	assert.equal(mod.view(s, guest('a')).myNotice, 'truth');
	assert.equal(mod.view(s, guest('a')).myAttempt, 1);
	// Outros jogadores não recebem nenhum aviso!
	assert.equal(mod.view(s, guest('b')).myNotice, null);
	assert.equal(mod.view(s, guest('b')).myAttempt, 0);

	// Tenta alias: incrementa myAttempt
	s = act(s, guest('a'), { type: 'bluff', text: 'o segredinho' });
	assert.equal(mod.view(s, guest('a')).myAttempt, 2);

	// Agora manda um caô de verdade: aviso some e caô fica salvo
	s = act(s, guest('a'), { type: 'bluff', text: 'abacaxi voador.' });
	assert.equal(s.bluffs.a, 'Abacaxi voador');
	assert.equal(mod.view(s, guest('a')).myNotice, null);
	assert.equal(mod.view(s, guest('a')).myBluff, 'Abacaxi voador');
	// Outro jogador não vê o caô da Ana durante writing
	assert.ok(!JSON.stringify(mod.view(s, guest('b'))).includes('Abacaxi voador'));
});

test('último caô abre voting; view esconde isTruth e autores, mas marca own e impede voto no próprio caô', () => {
	let s = { ...start(['a', 'b', 'c']), promptId: 'p1' };
	s = act(s, guest('a'), { type: 'bluff', text: 'Mentira A' });
	refused(s, guest('a'), { type: 'bluff', text: 'Outra' });
	s = act(s, guest('b'), { type: 'bluff', text: 'Mentira B' });
	assert.equal(s.phase, 'writing');
	s = act(s, guest('c'), { type: 'bluff', text: 'Mentira C' });

	assert.equal(s.phase, 'voting');
	assert.equal(s.options.length, 4);

	const vA = mod.view(s, guest('a'));
	assert.equal(vA.options.length, 4);
	// Nenhuma chave de autoria ou isTruth sai em voting
	for (const opt of vA.options) {
		assert.deepEqual(Object.keys(opt).sort(), ['id', 'own', 'text']);
	}
	const ownA = vA.options.find((o) => o.own)!;
	assert.equal(ownA.text, 'Mentira A');
	// Não pode votar no próprio caô
	refused(s, guest('a'), { type: 'vote', optionId: ownA.id });
});

test('último voto revela e soma +2 verdade e +1 por enganado; next segue até o fim', () => {
	let s = { ...start(['a', 'b', 'c'], 5), promptId: 'p1', totalRounds: 2 };
	s = act(s, guest('a'), { type: 'bluff', text: 'Mentira A' });
	s = act(s, guest('b'), { type: 'bluff', text: 'Mentira B' });
	s = act(s, guest('c'), { type: 'bluff', text: 'Mentira C' });

	const truthId = s.options.find((o) => o.isTruth)!.id;
	const bluffAId = s.options.find((o) => o.authors.includes('a'))!.id;

	// A acerta verdade (+2); B e C caem no caô de A (A ganha +2 = 4 pts)
	s = act(s, guest('a'), { type: 'vote', optionId: truthId });
	refused(s, guest('a'), { type: 'vote', optionId: truthId });
	s = act(s, guest('b'), { type: 'vote', optionId: bluffAId });
	assert.equal(s.phase, 'voting');
	s = act(s, guest('c'), { type: 'vote', optionId: bluffAId });

	assert.equal(s.phase, 'revealed');
	const scores = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
	assert.deepEqual(scores, { a: 4, b: 0, c: 0 });
	assert.equal(s.result?.answer, 'SegredoX');
	assert.equal(s.result?.note, 'Explicação secreta um.');

	// Só anfitrião avança
	refused(s, guest('b'), { type: 'next' });
	s = act(s, host('a'), { type: 'next' }, 22);
	assert.equal(s.phase, 'writing');
	assert.equal(s.round, 2);

	// Rodada 2: anfitrião pula direto sem nenhum caô -> revela sem votação
	s = act(s, host('a'), { type: 'open-vote' });
	assert.equal(s.phase, 'revealed');
	assert.equal(mod.isOver(s), false);
	s = act(s, host('a'), { type: 'next' });
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);
});

test('skip troca a pergunta em writing e recusa ações com turn antigo', () => {
	let s = start(['a', 'b', 'c']);
	const beforePrompt = s.promptId;
	const staleTurn = s.turn;
	refused(s, guest('b'), { type: 'skip' });
	s = act(s, host('a'), { type: 'skip' }, 33);
	assert.notEqual(s.promptId, beforePrompt);
	assert.equal(s.round, 1);
	assert.equal(mod.act(s, guest('b'), { type: 'bluff', text: 'Oi', turn: staleTurn }, ctx()).ok, false);
});

test('open-vote e reveal antecipados pelo anfitrião funcionam com jogadores faltando', () => {
	let s = { ...start(['a', 'b', 'c']), promptId: 'p1' };
	s = act(s, guest('a'), { type: 'bluff', text: 'Mentira A' });
	refused(s, guest('b'), { type: 'open-vote' });
	s = act(s, host('a'), { type: 'open-vote' });
	assert.equal(s.phase, 'voting');
	assert.equal(s.options.length, 2);

	const truthId = s.options.find((o) => o.isTruth)!.id;
	s = act(s, guest('b'), { type: 'vote', optionId: truthId });
	refused(s, guest('b'), { type: 'reveal' });
	s = act(s, host('a'), { type: 'reveal' });
	assert.equal(s.phase, 'revealed');
	assert.equal(s.players.find((p) => p.id === 'b')?.score, 2);
});

test('leave em writing abre voting sem precisar de rng; leave em voting revela; <2 ativos encerra', () => {
	let s = { ...start(['a', 'b', 'c']), promptId: 'p1' };
	s = act(s, guest('a'), { type: 'bluff', text: 'Mentira A' });
	s = act(s, guest('b'), { type: 'bluff', text: 'Mentira B' });
	// C sai -> A e B já mandaram -> abre voting sozinho!
	s = mod.leave(s, 'c');
	assert.equal(s.phase, 'voting');
	assert.equal(s.options.length, 3);

	const truthId = s.options.find((o) => o.isTruth)!.id;
	s = act(s, guest('a'), { type: 'vote', optionId: truthId });
	// B sai -> sobra só 1 ativo -> fim imediato!
	s = mod.leave(s, 'b');
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);
});

test('leave em voting com 3+ jogadores restantes revela quando todos os ativos já votaram', () => {
	let s = { ...start(['a', 'b', 'c', 'd']), promptId: 'p1' };
	for (const id of ['a', 'b', 'c', 'd']) {
		s = act(s, guest(id), { type: 'bluff', text: `Mentira ${id}` });
	}
	assert.equal(s.phase, 'voting');
	const truthId = s.options.find((o) => o.isTruth)!.id;
	s = act(s, guest('a'), { type: 'vote', optionId: truthId });
	s = act(s, guest('b'), { type: 'vote', optionId: truthId });
	s = act(s, guest('c'), { type: 'vote', optionId: truthId });
	s = mod.leave(s, 'd');
	assert.equal(s.phase, 'revealed');
});

test('finish encerra direto e carry evita repetir prompts na próxima partida', () => {
	let s = start(['a', 'b', 'c']);
	const firstPrompt = s.promptId;
	s = mod.finish(s);
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);

	const carried = mod.carry(s);
	assert.deepEqual(carried.used, [firstPrompt]);
	const second = mod.start(
		[
			{ id: 'a', name: 'A' },
			{ id: 'b', name: 'B' },
			{ id: 'c', name: 'C' }
		],
		{ rounds: 5 },
		{ ...ctx(7), carry: carried }
	);
	assert.notEqual(second.promptId, firstPrompt);
	assert.equal(second.used.length, 2);
});

test('parseSettings / parseAction / parseCarry validam entradas da rede', () => {
	assert.deepEqual(mod.defaultSettings(), { rounds: 5 });
	assert.deepEqual(mod.parseSettings(undefined), { rounds: 5 });
	assert.deepEqual(mod.parseSettings({ rounds: 7 }), { rounds: 7 });
	assert.deepEqual(mod.parseSettings({ rounds: 10 }), { rounds: 10 });
	for (const bad of [null, {}, { rounds: 3 }, { rounds: 8 }, { rounds: 5, extra: 1 }]) {
		assert.equal(mod.parseSettings(bad), null, JSON.stringify(bad));
	}

	assert.deepEqual(mod.parseAction({ type: 'bluff', text: 'Oi', turn: 1 }), { type: 'bluff', text: 'Oi', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'vote', optionId: 'o0', turn: 2 }), { type: 'vote', optionId: 'o0', turn: 2 });
	assert.deepEqual(mod.parseAction({ type: 'open-vote', turn: 1 }), { type: 'open-vote', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'skip', turn: 1 }), { type: 'skip', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'reveal', turn: 2 }), { type: 'reveal', turn: 2 });
	assert.deepEqual(mod.parseAction({ type: 'next', turn: 3 }), { type: 'next', turn: 3 });
	for (const bad of [
		null,
		'bluff',
		{ type: 'bluff', text: 5, turn: 1 },
		{ type: 'bluff', text: 'Oi' },
		{ type: 'vote', optionId: '', turn: 1 },
		{ type: 'vote', optionId: 0, turn: 1 },
		{ type: 'next', turn: 1.5 },
		{ type: 'outro', turn: 1 }
	]) {
		assert.equal(mod.parseAction(bad), null, JSON.stringify(bad));
	}
	assert.equal(mod.parseCarry({ used: ['p1'] }), null);
});
