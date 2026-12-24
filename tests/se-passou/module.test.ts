import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSePassouModule } from '#lib/games/se-passou/module.ts';
import { formatAnswer, scoreEntries } from '#lib/games/se-passou/rules.ts';
import type { SePassouData, SePassouSalaAction, SePassouSalaState } from '#lib/games/se-passou/types.ts';
import type { Viewer } from '#lib/sala/module.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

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

const mod = createSePassouModule(data);
const ctx = () => ({ rng: createSeededRng(7), now: 0 });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

type Move = { type: 'call' | 'skip' | 'spare' | 'next' } | { type: 'lose'; playerId: string };
const call: Move = { type: 'call' };
const skip: Move = { type: 'skip' };
const spare: Move = { type: 'spare' };
const next: Move = { type: 'next' };
const lose = (playerId: string): Move => ({ type: 'lose', playerId });

function start(...ids: string[]): SePassouSalaState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{},
		{ ...ctx(), carry: undefined }
	);
}

const onTurn = (s: SePassouSalaState, move: Move): SePassouSalaAction => ({ ...move, turn: s.turn });

function act(s: SePassouSalaState, by: Viewer, ...moves: Move[]): SePassouSalaState {
	return moves.reduce((state, move) => {
		const r = mod.act(state, by, onTurn(state, move), ctx());
		assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)}`);
		return r.state;
	}, s);
}

const refused = (s: SePassouSalaState, by: Viewer, move: Move) =>
	assert.equal(mod.act(s, by, onTurn(s, move), ctx()).ok, false, JSON.stringify(move));

const lives = (s: SePassouSalaState) => Object.fromEntries(s.players.map((p) => [p.id, p.lives]));

test('start: 3 vidas, rodada 1, pergunta no histórico', () => {
	const s = start('a', 'b');
	assert.equal(s.phase, 'question');
	assert.equal(s.round, 1);
	assert.deepEqual(lives(s), { a: 3, b: 3 });
	assert.deepEqual(s.history.used, [s.questionId]);
	assert.equal(s.calledBy, null);
	assert.equal(s.loserId, null);
});

test('resposta só sai do servidor depois do toque, inclusive para o anfitrião', () => {
	const s = start('a', 'b');
	for (const v of [host('a'), guest('b'), guest('')]) {
		const view = mod.view(s, v);
		assert.equal(view.answer, null);
		assert.ok(!JSON.stringify(view).includes('4321'));
		assert.ok(view.question.text.startsWith('Pergunta'));
	}
	const called = act(s, guest('b'), call);
	assert.equal(mod.view(called, guest('a')).answer, 4321);
	assert.equal(mod.view(mod.finish(s), guest('a')).answer, null);
});

test('call: qualquer vivo, primeiro toque vale, o segundo é recusado', () => {
	const s = start('a', 'b', 'c');
	refused(s, guest('z'), call);
	const called = act(s, guest('b'), call);
	assert.equal(called.phase, 'revealed');
	assert.equal(called.calledBy, 'b');
	refused(called, guest('c'), call);
	assert.equal(act(s, host('a'), call).calledBy, 'a');
});

test('call: quem está fora não toca, mas o anfitrião fora continua decidindo', () => {
	let s = start('a', 'b', 'c');
	for (let i = 0; i < 3; i++) s = act(act(s, guest('b'), call), host('a'), lose('a'), next);
	assert.deepEqual(lives(s), { a: 0, b: 3, c: 3 });
	refused(s, host('a'), call);
	s = act(s, host('a'), skip);
	s = act(act(s, guest('c'), call), host('a'), lose('c'));
	assert.deepEqual(lives(s), { a: 0, b: 3, c: 2 });
});

test('lose, spare, skip e next são só do anfitrião e só na fase certa', () => {
	const question = start('a', 'b');
	const revealed = act(question, guest('b'), call);
	const result = act(revealed, host('a'), lose('b'));
	const allowed = { question: ['skip'], revealed: ['lose', 'spare'], result: ['next'] };
	for (const [name, s] of Object.entries({ question, revealed, result })) {
		for (const move of [lose('a'), spare, skip, next]) {
			refused(s, guest('b'), move);
			if (!allowed[name as keyof typeof allowed].includes(move.type)) refused(s, host('a'), move);
		}
	}
});

test('lose: tira 1 vida de um vivo, uma vez só; next abre outra pergunta', () => {
	const revealed = act(start('a', 'b'), guest('b'), call);
	refused(revealed, host('a'), lose('z'));
	const result = act(revealed, host('a'), lose('b'));
	assert.equal(result.phase, 'result');
	assert.equal(result.loserId, 'b');
	assert.deepEqual(lives(result), { a: 3, b: 2 });
	const s = act(result, host('a'), next);
	assert.equal(s.phase, 'question');
	assert.equal(s.round, 2);
	assert.notEqual(s.questionId, result.questionId);
	assert.equal(s.calledBy, null);
	assert.equal(s.loserId, null);
	assert.equal(mod.view(s, guest('b')).answer, null);
});

test('spare: ninguém perde e a partida segue', () => {
	const s = act(act(start('a', 'b'), guest('b'), call), host('a'), spare);
	assert.equal(s.phase, 'result');
	assert.equal(s.loserId, null);
	assert.deepEqual(lives(s), { a: 3, b: 3 });
	assert.equal(act(s, host('a'), next).round, 2);
});

test('skip: troca a pergunta sem contar rodada', () => {
	const s = start('a', 'b');
	const skipped = act(s, host('a'), skip);
	assert.equal(skipped.round, 1);
	assert.notEqual(skipped.questionId, s.questionId);
});

test('ação de uma pergunta que já passou é recusada', () => {
	const s = start('a', 'b');
	const skipped = act(s, host('a'), skip);
	assert.equal(mod.act(skipped, guest('b'), { type: 'call', turn: s.turn }, ctx()).ok, false);
});

test('sobrou um: mostra o último resultado e next fecha a partida', () => {
	let s = start('a', 'b');
	for (let i = 0; i < 3; i++) {
		s = act(act(s, guest('a'), call), host('a'), lose('b'));
		assert.equal(mod.isOver(s), false);
		s = act(s, host('a'), next);
	}
	assert.equal(mod.isOver(s), true);
	assert.equal(s.players[1]?.eliminatedRound, 3);
	assert.deepEqual(scoreEntries(s.players), [
		{ name: 'A', score: 1003 },
		{ name: 'B', score: 3 }
	]);
});

test('leave: conta como desistência; quem já saiu não pode ser escolhido', () => {
	let s = act(start('a', 'b', 'c'), guest('b'), call);
	s = mod.leave(s, 'c');
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.players[2], { id: 'c', name: 'C', lives: 0, eliminatedRound: 1, left: true });
	refused(s, host('a'), lose('c'));
	assert.equal(mod.isOver(mod.leave(s, 'b')), true);
});

test('leave do vencedor na tela do último resultado: fecha e ele continua vencedor', () => {
	let s = start('a', 'b');
	for (let i = 0; i < 2; i++) s = act(act(s, guest('a'), call), host('a'), lose('b'), next);
	s = act(act(s, guest('a'), call), host('a'), lose('b'));
	const left = mod.leave(s, 'a');
	assert.equal(mod.isOver(left), true);
	assert.deepEqual(lives(left), { a: 3, b: 0 });
});

test('histórico: vai na visão só do anfitrião e segue para a próxima partida', () => {
	const s = start('a', 'b');
	assert.deepEqual(mod.view(s, host('a')).history, s.history);
	assert.equal('history' in mod.view(s, guest('b')), false);
	const again = mod.start([{ id: 'a', name: 'A' }], {}, { ...ctx(), carry: mod.carry(s) });
	assert.equal(again.history.used.length, 2);
	assert.deepEqual(mod.parseCarry({ used: ['q1', 'x', 3], cycle: ['geo', 'x'] }), { used: ['q1'], cycle: ['geo'] });
	assert.equal(mod.parseCarry({ used: 'q1' }), null);
});

test('parseAction e parseSettings recusam lixo', () => {
	assert.deepEqual(mod.parseAction({ type: 'call', turn: 1, x: 2 }), { type: 'call', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'lose', playerId: 'a', turn: 1 }), { type: 'lose', playerId: 'a', turn: 1 });
	for (const raw of [null, 'call', { type: 'call' }, { type: 'lose', turn: 1 }, { type: 'x', turn: 1 }]) {
		assert.equal(mod.parseAction(raw), null);
	}
	assert.deepEqual(mod.parseSettings(undefined), {});
	assert.equal(mod.parseSettings({ a: 1 }), null);
});

test('estado é JSON puro', () => {
	const s = act(start('a', 'b'), guest('b'), call);
	assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('formatAnswer', () => {
	assert.equal(formatAnswer({ answer: 384400, unit: 'km' }), '384.400 km');
	assert.equal(formatAnswer({ answer: 13.29 }), '13,29');
});
