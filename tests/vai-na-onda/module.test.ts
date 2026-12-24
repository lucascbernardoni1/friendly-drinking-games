import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSE_GRACE_MS, HOST_AWAY_MS } from '#lib/games/meia-palavra/timeline.ts';
import { createVaiNaOndaModule } from '#lib/games/vai-na-onda/module.ts';
import type { VaiNaOndaAction, VaiNaOndaData, VaiNaOndaState } from '#lib/games/vai-na-onda/types.ts';
import type { Viewer } from '#lib/sala/module.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

const data: VaiNaOndaData = {
	categories: [
		{ id: 'c1', name: 'Comida', theme: 'comida' },
		{ id: 'c2', name: 'Casa', theme: 'casa' }
	],
	prompts: [0, 1, 2, 3, 4, 5].map((n) => ({ id: `p-${n}`, category: n % 2 ? 'c1' : 'c2', text: `Pergunta ${n}` }))
};

const T0 = 1000;
const DEADLINE = T0 + 30000;
const mod = createVaiNaOndaModule(data);
const ctx = (now = T0) => ({ rng: createSeededRng(7), now });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(ids: string[], rounds = 5): VaiNaOndaState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ rounds, seconds: 30 },
		{ ...ctx(), carry: undefined }
	);
}

type Move = VaiNaOndaAction extends infer A ? (A extends unknown ? Omit<A, 'turn'> : never) : never;
const run = (s: VaiNaOndaState, by: Viewer, move: Move, now = T0) =>
	mod.act(s, by, { ...move, turn: s.turn } as VaiNaOndaAction, ctx(now));

function act(s: VaiNaOndaState, by: Viewer, move: Move, now = T0): VaiNaOndaState {
	const r = run(s, by, move, now);
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)} (${r.ok ? '' : r.reason})`);
	return r.state;
}
const refused = (s: VaiNaOndaState, by: Viewer, move: Move, now = T0) =>
	assert.equal(run(s, by, move, now).ok, false, JSON.stringify(move));

const say = (text: string): Move => ({ type: 'answer', text });
const totals = (s: VaiNaOndaState) =>
	Object.fromEntries(mod.view(s, guest('a')).players.map((p) => [p.id, p.score]));
const groupsOf = (s: VaiNaOndaState) =>
	mod.view(s, guest('a')).groups!.map((g) => [g.label, g.members.map((m) => m.id).join(''), g.points, g.wave]);

/** Ids "a"… respondendo `texts` na ordem; "a" é a anfitriã. */
function revealed(...texts: string[]): VaiNaOndaState {
	const ids = texts.map((_, i) => 'abcdefgh'[i]!);
	let s = start(ids);
	texts.forEach((text, i) => (s = act(s, i === 0 ? host('a') : guest(ids[i]!), say(text))));
	return s;
}

test('começo: pergunta sorteada, tempo correndo e ninguém enviou', () => {
	const v = mod.view(start(['a', 'b', 'c']), guest('a'));
	assert.equal(v.phase, 'writing');
	assert.deepEqual([v.round, v.totalRounds, v.openedAt, v.answerMs], [1, 5, T0, 30000]);
	assert.match(v.prompt.text, /^Pergunta \d$/);
	assert.deepEqual(v.players.map((p) => p.sent), [false, false, false]);
	assert.deepEqual([v.groups, v.silent, v.me], [null, null, 'a']);
});

test('na escrita, ninguém vê o texto alheio', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('b'), say('morango'));
	const v = mod.view(s, guest('a'));
	assert.equal(v.myAnswer, null);
	assert.equal(JSON.stringify(v).includes('morango'), false);
	assert.equal(mod.view(s, guest('b')).myAnswer, 'morango');
});

test('revela quando todos enviam: grupos do maior pro menor, 1 ponto por pessoa igual', () => {
	const s = revealed('cereja', 'morango', 'Morangos', 'maçã', 'o morango!', 'maca');
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(groupsOf(s), [
		['morango', 'bce', 2, true],
		['maçã', 'df', 1, false],
		['cereja', 'a', 0, false]
	]);
	assert.deepEqual(mod.view(s, guest('a')).groups![0]!.texts, ['morango', 'Morangos', 'o morango!']);
	assert.deepEqual(totals(s), { a: 0, b: 2, c: 2, d: 1, e: 2, f: 1 });
});

test('empate no maior grupo: os dois são a onda', () => {
	const s = revealed('pato', 'gato', 'pato', 'gato');
	assert.deepEqual(
		groupsOf(s).map(([label, , , wave]) => [label, wave]),
		[
			['pato', true],
			['gato', true]
		]
	);
});

test('todo mundo sozinho: ninguém é a onda', () => {
	const s = revealed('pato', 'gato', 'rato');
	assert.deepEqual(groupsOf(s).map(([, , , wave]) => wave), [false, false, false]);
});

test('resposta vazia, repetida ou depois do prazo com folga: recusada', () => {
	let s = start(['a', 'b', 'c']);
	refused(s, guest('b'), say('   '));
	refused(s, guest('b'), say('tarde'), DEADLINE + CLOSE_GRACE_MS + 1);
	refused(s, guest('x'), say('não joga'));
	s = act(s, guest('b'), say('cedo'));
	refused(s, guest('b'), say('de novo'));
});

test('fim do tempo: fecha só depois da folga, e quem não mandou fica de fora', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('b'), say('água'));
	refused(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS - 1);
	s = act(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	const v = mod.view(s, guest('a'));
	assert.deepEqual(v.silent, [
		{ id: 'a', name: 'A' },
		{ id: 'c', name: 'C' }
	]);
	assert.equal(v.groups!.length, 1);
});

test('juntar: só a anfitriã, na revelação, e os pontos se refazem', () => {
	let s = revealed('ovo', 'água', 'ovo', 'garrafa de água', 'ovo', 'agua');
	const [ovo, agua, garrafa] = mod.view(s, guest('a')).groups!.map((g) => g.id);
	refused(s, guest('b'), { type: 'merge', from: garrafa!, into: agua! });
	refused(s, host('a'), { type: 'merge', from: agua!, into: agua! });
	refused(s, host('a'), { type: 'merge', from: 'g-x', into: agua! });
	s = act(s, host('a'), { type: 'merge', from: garrafa!, into: agua! });
	assert.deepEqual(groupsOf(s), [
		['ovo', 'ace', 2, true],
		['água', 'bdf', 2, true]
	]);
	assert.equal(mod.view(s, guest('a')).groups![1]!.joined, true);
	assert.equal(mod.view(s, guest('a')).groups![0]!.joined, false);
	assert.equal(ovo, mod.view(s, guest('a')).groups![0]!.id);
});

test('juntar na escrita: recusado', () => {
	const s = act(start(['a', 'b', 'c']), guest('b'), say('x'));
	refused(s, host('a'), { type: 'merge', from: 'g-b', into: 'g-b' });
});

test('junção encadeada e separar: cada resposta volta ao grupo do app', () => {
	let s = revealed('pato', 'gato', 'rato', 'pato');
	const [pato, gato, rato] = mod.view(s, guest('a')).groups!.map((g) => g.id) as [string, string, string];
	s = act(s, host('a'), { type: 'merge', from: gato, into: rato });
	s = act(s, host('a'), { type: 'merge', from: rato, into: pato });
	assert.deepEqual(groupsOf(s), [['pato', 'abcd', 3, true]]);
	s = act(s, host('a'), { type: 'split', group: pato });
	assert.deepEqual(groupsOf(s), [
		['pato', 'ad', 1, true],
		['gato', 'b', 0, false],
		['rato', 'c', 0, false]
	]);
	refused(s, host('a'), { type: 'split', group: gato });
});

test('próxima rodada: pontos entram no placar e a pergunta muda', () => {
	let s = revealed('pato', 'pato', 'gato');
	refused(s, guest('b'), { type: 'next' }, T0 + HOST_AWAY_MS - 1);
	const before = s.promptId;
	s = act(s, host('a'), { type: 'next' });
	assert.equal(s.phase, 'writing');
	assert.equal(s.round, 2);
	assert.notEqual(s.promptId, before);
	assert.deepEqual(
		s.players.map((p) => p.score),
		[1, 1, 0]
	);
	assert.deepEqual(s.answers, []);
});

test('anfitriã fora: outro jogador passa depois da espera', () => {
	const s = revealed('pato', 'pato', 'gato');
	assert.equal(act(s, guest('b'), { type: 'next' }, s.revealedAt! + HOST_AWAY_MS).round, 2);
});

test('última rodada: vai para o fim com os pontos', () => {
	let s = mod.start(
		['a', 'b', 'c'].map((id) => ({ id, name: id })),
		{ rounds: 5, seconds: 30 },
		{ ...ctx(), carry: undefined }
	);
	for (let round = 1; round <= 5; round++) {
		s = act(s, host('a'), say('x'));
		s = act(s, guest('b'), say('x'));
		s = act(s, guest('c'), say('y'));
		s = act(s, host('a'), { type: 'next' });
	}
	assert.equal(s.phase, 'end');
	assert.deepEqual(
		s.players.map((p) => p.score),
		[5, 5, 0]
	);
	assert.equal(mod.isOver(s), true);
});

test('pular: só a anfitriã, na escrita, troca a pergunta e apaga as respostas', () => {
	let s = act(start(['a', 'b', 'c']), guest('b'), say('x'));
	refused(s, guest('b'), { type: 'skip' });
	const before = s.promptId;
	s = act(s, host('a'), { type: 'skip' });
	assert.notEqual(s.promptId, before);
	assert.deepEqual([s.answers, s.round], [[], 1]);
});

test('sair: mantém os pontos; com menos de 3 a partida acaba', () => {
	let s = start(['a', 'b', 'c', 'd']);
	s = mod.leave(s, 'd');
	assert.equal(s.phase, 'writing');
	assert.equal(s.players.find((p) => p.id === 'd')!.left, true);
	s = mod.leave(s, 'c');
	assert.equal(s.phase, 'end');
});

test('quem sai depois de revelar continua no grupo', () => {
	let s = revealed('pato', 'pato', 'pato', 'gato');
	s = mod.leave(s, 'b');
	assert.deepEqual(groupsOf(s)[0], ['pato', 'abc', 2, true]);
});

test('encerrar na revelação conta a rodada; na escrita, não', () => {
	assert.deepEqual(
		mod.finish(revealed('pato', 'pato', 'gato')).players.map((p) => p.score),
		[1, 1, 0]
	);
	const writing = act(start(['a', 'b', 'c']), guest('b'), say('x'));
	assert.deepEqual(
		mod.finish(writing).players.map((p) => p.score),
		[0, 0, 0]
	);
});

test('parseSettings e parseAction recusam o que não é do jogo', () => {
	assert.deepEqual(mod.parseSettings({ rounds: 8, seconds: 30 }), { rounds: 8, seconds: 30 });
	assert.equal(mod.parseSettings({ rounds: 7, seconds: 30 }), null);
	assert.equal(mod.parseSettings({ rounds: 8, seconds: 30, extra: 1 }), null);
	assert.deepEqual(mod.parseAction({ type: 'merge', from: 'g-a', into: 'g-b', turn: 1 }), {
		type: 'merge',
		from: 'g-a',
		into: 'g-b',
		turn: 1
	});
	assert.equal(mod.parseAction({ type: 'merge', from: 'g-a', turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'answer', text: 3, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'voto', turn: 1 }), null);
});

test('histórico: só a anfitriã recebe, e fora da escrita', () => {
	const s = revealed('pato', 'pato', 'gato');
	assert.ok(mod.view(s, host('a')).history);
	assert.equal(mod.view(s, guest('b')).history, undefined);
	assert.equal(mod.view(start(['a', 'b', 'c']), host('a')).history, undefined);
});
