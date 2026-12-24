import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSeededRng } from '#lib/utils/seeded.ts';
import { createChutometroModule } from '#lib/games/chutometro/module.ts';
import type { ChutometroAction, ChutometroState } from '#lib/games/chutometro/types.ts';
import type { SePassouData } from '#lib/games/se-passou/types.ts';
import type { Viewer } from '#lib/sala/module.ts';

/** Todas as respostas são 4321: número que não aparece em mais nada do estado. */
const data: SePassouData = {
	categories: [
		{ id: 'geo', name: 'Geografia', theme: 'mapa' },
		{ id: 'hist', name: 'História', theme: 'historia' }
	],
	questions: [
		{ id: 'q1', category: 'geo', question: 'Pergunta um?', answer: 4321, unit: 'm' },
		{ id: 'q2', category: 'hist', question: 'Pergunta dois?', answer: 4321, unit: 'anos', asOf: '2026-01-01' },
		{ id: 'q3', category: 'geo', question: 'Pergunta três?', answer: 4321 },
		{ id: 'q4', category: 'hist', question: 'Pergunta quatro?', answer: 4321 }
	]
};

const mod = createChutometroModule(data);
const ctx = () => ({ rng: createSeededRng(7), now: 0 });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(...ids: string[]): ChutometroState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{},
		{ ...ctx(), carry: undefined }
	);
}

/** Ação sem o turn: os helpers usam o da pergunta na tela, como a página faz. */
type Move = { type: 'guess'; value: number } | { type: 'reveal' } | { type: 'skip' } | { type: 'next' };
const onTurn = (state: ChutometroState, move: Move): ChutometroAction => ({ ...move, turn: state.turn });

function act(state: ChutometroState, by: Viewer, move: Move): ChutometroState {
	const r = mod.act(state, by, onTurn(state, move), ctx());
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)}`);
	return r.state;
}

const refused = (state: ChutometroState, by: Viewer, move: Move) =>
	assert.equal(mod.act(state, by, onTurn(state, move), ctx()).ok, false, JSON.stringify(move));

const guess = (value: number): Move => ({ type: 'guess', value });
const lives = (s: ChutometroState) => Object.fromEntries(s.players.map((p) => [p.id, p.lives]));

test('start: 3 vidas, rodada 1, guessing, pergunta registrada no histórico', () => {
	const s = start('a', 'b');
	assert.equal(s.phase, 'guessing');
	assert.equal(s.round, 1);
	assert.deepEqual(s.players, [
		{ id: 'a', name: 'A', lives: 3, eliminatedRound: null, left: false },
		{ id: 'b', name: 'B', lives: 3, eliminatedRound: null, left: false }
	]);
	assert.ok(data.questions.some((q) => q.id === s.questionId));
	assert.deepEqual(s.history.used, [s.questionId]);
	assert.deepEqual(s.guesses, {});
	assert.equal(s.result, null);
	assert.equal(s.restarted, false);
});

test('guess: só vivo, só uma vez, só em guessing', () => {
	let s = start('a', 'b', 'c');
	refused(s, guest('z'), guess(10));
	s = act(s, guest('a'), guess(10));
	assert.deepEqual(s.guesses, { a: 10 });
	refused(s, guest('a'), guess(11));
	const dead = { ...s, players: s.players.map((p) => (p.id === 'c' ? { ...p, lives: 0, eliminatedRound: 1 } : p)) };
	refused(dead, guest('c'), guess(10));
});

test('guess guarda o valor em centésimos', () => {
	const s = act(start('a', 'b'), guest('a'), guess(0.1 + 0.2));
	assert.equal(s.guesses.a, 0.3);
});

test('último vivo a chutar revela e tira vida do mais longe', () => {
	let s = start('a', 'b', 'c', 'd', 'e');
	const values = { a: 4305, b: 4325, c: 4321, d: 4321, e: 4317 };
	for (const [id, v] of Object.entries(values)) {
		assert.equal(s.phase, 'guessing');
		s = act(s, guest(id), guess(v));
	}
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.result?.losers, ['a']);
	assert.deepEqual(lives(s), { a: 2, b: 3, c: 3, d: 3, e: 3 });
	refused(s, guest('a'), guess(1));
});

test('reveal: só anfitrião; quem não chutou perde', () => {
	let s = start('a', 'b', 'c');
	s = act(s, guest('a'), guess(1));
	s = act(s, guest('b'), guess(9000));
	refused(s, guest('b'), { type: 'reveal' });
	s = act(s, host('a'), { type: 'reveal' });
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.result?.losers, ['c']);
	assert.deepEqual(lives(s), { a: 3, b: 3, c: 2 });
	refused(s, host('a'), { type: 'reveal' });
});

test('empate geral não tira vida de ninguém (1x1)', () => {
	let s = start('a', 'b');
	s = act(s, guest('a'), guess(4320));
	s = act(s, guest('b'), guess(4322));
	assert.deepEqual(s.result?.losers, []);
	assert.deepEqual(lives(s), { a: 3, b: 3 });
});

test('view em guessing não vaza resposta nem chute alheio', () => {
	let s = start('a', 'b');
	s = act(s, guest('b'), guess(98765));
	const json = JSON.stringify(mod.view(s, host('a')));
	assert.ok(!json.includes('98765'));
	assert.ok(!json.includes('4321'));
	const forB = mod.view(s, guest('b'));
	assert.equal(forB.myGuess, 98765);
	assert.equal(forB.result, null);
	assert.deepEqual(
		forB.players.map((p) => p.sent),
		[false, true]
	);
});

test('view em revealed mostra tudo; pergunta com categoria', () => {
	let s = start('a', 'b');
	s = act(s, guest('a'), guess(10));
	s = act(s, guest('b'), guess(20));
	const v = mod.view(s, guest('a'));
	assert.equal(v.result?.answer, 4321);
	assert.deepEqual(
		v.result?.entries.map((e) => e.guess),
		[20, 10]
	);
	const q = data.questions.find((x) => x.id === s.questionId);
	const cat = data.categories.find((c) => c.id === q?.category);
	assert.equal(v.question.text, q?.question);
	assert.equal(v.question.categoryName, cat?.name);
	assert.equal(v.question.categoryTheme, cat?.theme);
});

test('skip: nova pergunta, chutes zerados, mesma rodada', () => {
	let s = act(start('a', 'b'), guest('a'), guess(10));
	refused(s, guest('a'), { type: 'skip' });
	const before = s.questionId;
	s = act(s, host('b'), { type: 'skip' });
	assert.notEqual(s.questionId, before);
	assert.deepEqual(s.guesses, {});
	assert.equal(s.round, 1);
	assert.equal(s.history.used.length, 2);
});

test('ação de uma pergunta que já passou é recusada (ex.: chute que ficou na fila sem conexão)', () => {
	let s = start('a', 'b', 'c');
	assert.equal(s.turn, 1);
	const stale = s.turn;
	s = act(s, host('a'), { type: 'skip' });
	assert.equal(s.turn, 2);
	assert.equal(mod.act(s, guest('b'), { type: 'guess', value: 5, turn: stale }, ctx()).ok, false);
	s = act(s, guest('a'), guess(1));
	s = act(s, host('a'), { type: 'reveal' });
	assert.equal(mod.act(s, host('a'), { type: 'next', turn: stale }, ctx()).ok, false);
	s = act(s, host('a'), { type: 'next' });
	assert.equal(s.turn, 3);
	assert.equal(mod.view(s, guest('b')).turn, 3);
	assert.equal(mod.act(s, guest('c'), { type: 'guess', value: 5, turn: 2 }, ctx()).ok, false);
	assert.equal(mod.act(s, guest('c'), { type: 'guess', value: 5, turn: 3 }, ctx()).ok, true);
});

test('next: revealed → guessing rodada 2; com 1 vivo → end', () => {
	let s = start('a', 'b', 'c');
	refused(s, host('a'), { type: 'next' });
	s = act(s, guest('a'), guess(1));
	s = act(s, guest('b'), guess(2));
	s = act(s, host('a'), { type: 'reveal' });
	refused(s, guest('b'), { type: 'next' });
	const before = s.questionId;
	s = act(s, host('a'), { type: 'next' });
	assert.equal(s.phase, 'guessing');
	assert.equal(s.round, 2);
	assert.deepEqual(s.guesses, {});
	assert.equal(s.result, null);
	assert.notEqual(s.questionId, before);

	let last = start('a', 'b');
	last = { ...last, players: last.players.map((p) => ({ ...p, lives: 1 })) };
	last = act(last, guest('a'), guess(4321));
	last = act(last, guest('b'), guess(0));
	assert.equal(last.phase, 'revealed');
	assert.equal(mod.isOver(last), false);
	last = act(last, host('a'), { type: 'next' });
	assert.equal(last.phase, 'end');
	assert.equal(mod.isOver(last), true);
});

test('vida zerada marca eliminatedRound', () => {
	let s = start('a', 'b', 'c');
	s = { ...s, players: s.players.map((p) => (p.id === 'c' ? { ...p, lives: 1 } : p)) };
	s = act(s, guest('a'), guess(4321));
	s = act(s, guest('b'), guess(4321));
	s = act(s, guest('c'), guess(0));
	const c = s.players.find((p) => p.id === 'c');
	assert.equal(c?.lives, 0);
	assert.equal(c?.eliminatedRound, 1);
});

test('leave: elimina na hora; revela se os vivos restantes já chutaram; acaba se sobrou 1', () => {
	let s = start('a', 'b', 'c');
	s = act(s, guest('a'), guess(1));
	s = act(s, guest('b'), guess(2));
	s = mod.leave(s, 'c');
	assert.deepEqual(s.players[2], { id: 'c', name: 'C', lives: 0, eliminatedRound: 1, left: true });
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(
		s.result?.entries.map((e) => e.id),
		['b', 'a']
	);

	let duo = start('a', 'b');
	duo = mod.leave(duo, 'a');
	assert.equal(duo.phase, 'end');
	assert.equal(mod.isOver(duo), true);
});

test('finish: vai para end sem revelar', () => {
	let s = act(start('a', 'b', 'c'), guest('a'), guess(1));
	s = mod.finish(s);
	assert.equal(s.phase, 'end');
	assert.equal(s.result, null);
	assert.deepEqual(lives(s), { a: 3, b: 3, c: 3 });
});

test('carry devolve o histórico; start com esse carry não repete pergunta', () => {
	const first = start('a', 'b');
	assert.deepEqual(mod.carry(first), first.history);
	const second = mod.start([{ id: 'a', name: 'A' }], {}, { ...ctx(), carry: mod.carry(first) });
	assert.notEqual(second.questionId, first.questionId);
	assert.equal(second.history.used.length, 2);
});

test('view: history só para o anfitrião; espectador tem isPlayer false', () => {
	const s = start('a', 'b');
	assert.deepEqual(mod.view(s, host('a')).history, s.history);
	assert.equal('history' in mod.view(s, guest('b')), false);
	const spectator = mod.view(s, guest('z'));
	assert.equal(spectator.isPlayer, false);
	assert.equal(spectator.myGuess, null);
	assert.equal(mod.view(s, guest('a')).isPlayer, true);
});

test('parseAction / parseCarry / parseSettings recusam formas erradas', () => {
	assert.deepEqual(mod.parseAction({ type: 'guess', value: 3, turn: 2 }), { type: 'guess', value: 3, turn: 2 });
	assert.deepEqual(mod.parseAction({ type: 'reveal', turn: 1 }), { type: 'reveal', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'skip', turn: 1 }), { type: 'skip', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'next', turn: 1 }), { type: 'next', turn: 1 });
	for (const raw of [
		null,
		'guess',
		{ type: 'guess', value: '3', turn: 1 },
		{ type: 'guess', value: Infinity, turn: 1 },
		{ type: 'guess', value: 3 },
		{ type: 'reveal' },
		{ type: 'next', turn: 1.5 },
		{ type: 'x', turn: 1 }
	]) {
		assert.equal(mod.parseAction(raw), null, JSON.stringify(raw));
	}
	assert.deepEqual(mod.parseSettings({}), {});
	assert.deepEqual(mod.parseSettings(undefined), {});
	assert.equal(mod.parseSettings({ a: 1 }), null);
	assert.deepEqual(mod.defaultSettings(), {});
	assert.deepEqual(mod.parseCarry({ used: ['q1', 'zz', 3], cycle: ['geo', 'xx'] }), { used: ['q1'], cycle: ['geo'] });
	assert.equal(mod.parseCarry('x'), null);
	assert.equal(mod.parseCarry({ used: 'q1', cycle: [] }), null);
});
