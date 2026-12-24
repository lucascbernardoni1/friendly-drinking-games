import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDiferentaoModule } from '#lib/games/diferentao/module.ts';
import type { DiferentaoAction, DiferentaoState } from '#lib/games/diferentao/types.ts';
import { CLOSE_GRACE_MS, HOST_AWAY_MS } from '#lib/games/meia-palavra/timeline.ts';
import type { VaiNaOndaData } from '#lib/games/vai-na-onda/types.ts';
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
const mod = createDiferentaoModule(data);
const ctx = (now = T0) => ({ rng: createSeededRng(7), now });
const host: Viewer = { id: 'a', isHost: true };
const guest = (id: string): Viewer => ({ id, isHost: false });

const start = (ids: string[], rounds = 5): DiferentaoState =>
	mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ rounds, seconds: 30 },
		{ ...ctx(), carry: undefined }
	);

type Move = DiferentaoAction extends infer A ? (A extends unknown ? Omit<A, 'turn'> : never) : never;
const run = (s: DiferentaoState, by: Viewer, move: Move, now = T0) =>
	mod.act(s, by, { ...move, turn: s.turn } as DiferentaoAction, ctx(now));

function act(s: DiferentaoState, by: Viewer, move: Move, now = T0): DiferentaoState {
	const r = run(s, by, move, now);
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)} (${r.ok ? '' : r.reason})`);
	return r.state;
}
const refused = (s: DiferentaoState, by: Viewer, move: Move, now = T0) =>
	assert.equal(run(s, by, move, now).ok, false, JSON.stringify(move));

const say = (text: string): Move => ({ type: 'answer', text });
const scores = (s: DiferentaoState) => mod.view(s, host).players.map((p) => p.score);
const labels = (s: DiferentaoState) => mod.view(s, host).groups!.map((g) => g.label);
const groupOf = (s: DiferentaoState, id: string) => s.answers.find((a) => a.id === id)!.group!;

/** Ids "a"… respondendo `texts` na ordem; "a" é o anfitrião. */
function revealed(...texts: string[]): DiferentaoState {
	const ids = [...'abcdefgh'].slice(0, texts.length);
	let s = start(ids);
	texts.forEach((text, i) => (s = act(s, i === 0 ? host : guest(ids[i]!), say(text))));
	return s;
}

test('só a repetida fica sem ponto, e as únicas vêm primeiro', () => {
	const s = revealed('vodka', 'tequila', 'Tequila!', 'rum', 'gin');
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(scores(s), [1, 0, 0, 1, 1]);
	assert.deepEqual(labels(s), ['vodka', 'rum', 'gin', 'tequila']);
});

test('invalidar tira o ponto, não muda a ordem, e aceitar devolve', () => {
	let s = revealed('Nescau', 'rum', 'gin');
	const group = groupOf(s, 'a');
	refused(s, guest('b'), { type: 'judge', group, valid: false });
	refused(s, host, { type: 'judge', group: 'g-z', valid: false });
	refused(s, host, { type: 'judge', group, valid: true });
	s = act(s, host, { type: 'judge', group, valid: false });
	assert.deepEqual(scores(s), [0, 1, 1]);
	assert.deepEqual(labels(s), ['Nescau', 'rum', 'gin']);
	assert.equal(mod.view(s, host).groups![0]!.valid, false);
	s = act(s, host, { type: 'judge', group, valid: true });
	assert.deepEqual(scores(s), [1, 1, 1]);
});

test('juntar tira o ponto dos dois, e separar devolve', () => {
	let s = revealed('pinga', 'cachaça', 'gin');
	const move: Move = { type: 'merge', from: groupOf(s, 'a'), into: groupOf(s, 'b') };
	refused(s, guest('b'), move);
	s = act(s, host, move);
	assert.deepEqual(scores(s), [0, 0, 1]);
	s = act(s, host, { type: 'split', group: groupOf(s, 'a') });
	assert.deepEqual(scores(s), [1, 1, 1]);
	refused(s, host, { type: 'split', group: groupOf(s, 'a') });
});

test('separar abre o grupo que o app juntou por engano', () => {
	let s = revealed('cerveja', 'cereja', 'cervejas', 'gin');
	assert.deepEqual(scores(s), [0, 0, 0, 1]);
	assert.equal(mod.view(s, host).groups!.find((g) => g.label === 'cerveja')!.splittable, true);
	s = act(s, host, { type: 'split', group: groupOf(s, 'a') });
	assert.deepEqual(scores(s), [0, 1, 0, 1]);
	assert.equal(groupOf(s, 'a'), groupOf(s, 'c'));
	refused(s, host, { type: 'split', group: groupOf(s, 'a') });
});

test('separar desfaz primeiro a junção do anfitrião', () => {
	let s = revealed('melancia', 'melansia', 'uva');
	s = act(s, host, { type: 'merge', from: groupOf(s, 'a'), into: groupOf(s, 'c') });
	assert.equal(mod.view(s, host).groups!.length, 1);
	s = act(s, host, { type: 'split', group: groupOf(s, 'a') });
	assert.deepEqual(scores(s), [0, 0, 1]);
	s = act(s, host, { type: 'split', group: groupOf(s, 'a') });
	assert.deepEqual(scores(s), [1, 1, 1]);
});

test('quem é juntado assume a validade do destino', () => {
	let s = revealed('Nescau', 'Toddy', 'gin');
	s = act(s, host, { type: 'judge', group: groupOf(s, 'a'), valid: false });
	s = act(s, host, { type: 'merge', from: groupOf(s, 'b'), into: groupOf(s, 'a') });
	assert.ok(s.answers.filter((a) => a.id !== 'c').every((a) => !a.valid));
	s = act(s, host, { type: 'split', group: groupOf(s, 'a') });
	assert.deepEqual(scores(s), [0, 0, 1]);
});

test('na escrita ninguém vê a resposta dos outros', () => {
	const s = act(start(['a', 'b', 'c']), host, say('  segredo  total '));
	assert.equal(mod.view(s, host).myAnswer, 'segredo total');
	const other = mod.view(s, guest('b'));
	assert.equal(other.groups, null);
	assert.equal(JSON.stringify(other).includes('segredo'), false);
	refused(s, host, say('de novo'));
	refused(s, guest('b'), say('   '));
	refused(s, host, { type: 'judge', group: 'g-a', valid: false });
	assert.equal(mod.act(s, guest('b'), { type: 'answer', text: 'oi', turn: s.turn + 1 }, ctx()).ok, false);
});

test('fim do tempo sem resposta nenhuma revela lista vazia', () => {
	let s = start(['a', 'b', 'c']);
	refused(s, guest('b'), { type: 'close' }, DEADLINE);
	s = act(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	const v = mod.view(s, host);
	assert.deepEqual(v.groups, []);
	assert.equal(v.silent!.length, 3);
	assert.deepEqual(scores(s), [0, 0, 0]);
});

test('passar soma os pontos uma vez, e a última rodada acaba a partida', () => {
	let s = revealed('vodka', 'rum', 'rum');
	refused(s, guest('b'), { type: 'next' }, T0 + HOST_AWAY_MS - 1);
	s = act(s, guest('b'), { type: 'next' }, T0 + HOST_AWAY_MS);
	assert.equal(s.round, 2);
	assert.deepEqual(scores(s), [1, 0, 0]);
	s = { ...s, round: s.totalRounds };
	for (const [by, text] of [[host, 'gin'], [guest('b'), 'uva'], [guest('c'), 'uva']] as const) s = act(s, by, say(text));
	s = act(s, host, { type: 'next' });
	assert.ok(mod.isOver(s));
	assert.deepEqual(scores(s), [2, 0, 0]);
});

test('saída: resposta some na escrita, e com menos de 3 acaba', () => {
	let s = act(start(['a', 'b', 'c', 'd']), guest('d'), say('gin'));
	s = mod.leave(s, 'd');
	assert.equal(s.answers.length, 0);
	assert.equal(s.phase, 'writing');
	assert.equal(mod.leave(s, 'c').phase, 'end');
});

test('pular troca a pergunta e limpa as respostas', () => {
	const s = act(start(['a', 'b', 'c']), host, say('gin'));
	refused(s, guest('b'), { type: 'skip' });
	const next = act(s, host, { type: 'skip' });
	assert.notEqual(next.promptId, s.promptId);
	assert.equal(next.round, 1);
	assert.deepEqual(next.answers, []);
});

test('parse: só aceita formatos conhecidos', () => {
	assert.deepEqual(mod.parseAction({ type: 'judge', group: 'g-a', valid: false, turn: 1, x: 1 }), {
		type: 'judge',
		group: 'g-a',
		valid: false,
		turn: 1
	});
	assert.equal(mod.parseAction({ type: 'judge', group: 'g-a', valid: 'não', turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'next' }), null);
	assert.equal(mod.parseSettings({ rounds: 7, seconds: 30 }), null);
	assert.deepEqual(mod.parseSettings({ rounds: 5, seconds: 60 }), { rounds: 5, seconds: 60 });
});
