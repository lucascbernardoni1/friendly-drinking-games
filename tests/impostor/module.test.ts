import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSeededRng } from '#lib/utils/seeded.ts';
import { pairKey } from '#lib/games/impostor/deal.ts';
import { createImpostorModule } from '#lib/games/impostor/module.ts';
import type {
	ImpostorData,
	ImpostorSalaAction,
	ImpostorSalaCarry,
	ImpostorSalaState
} from '#lib/games/impostor/types.ts';
import type { Viewer } from '#lib/sala/module.ts';

const data: ImpostorData = {
	pairs: [
		{ a: 'Alfa', b: 'Beta', category: 'x' },
		{ a: 'Gama', b: 'Delta', category: 'x' },
		{ a: 'Sigma', b: 'Zeta', category: 'x' }
	]
};

const mod = createImpostorModule(data);
const ctx = (seed = 7) => ({ rng: createSeededRng(seed), now: 0 });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(ids: string[], outId: string | null = null, carry?: ImpostorSalaCarry, seed = 7, impostorKnows = false): ImpostorSalaState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ outId, impostorKnows },
		{ ...ctx(seed), carry }
	);
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** Ação sem o turn: os helpers usam o do estado, como a página faz com o da tela. */
type Move = DistributiveOmit<ImpostorSalaAction, 'turn'>;
const onTurn = (s: ImpostorSalaState, move: Move) => ({ ...move, turn: s.turn }) as ImpostorSalaAction;

function act(s: ImpostorSalaState, by: Viewer, move: Move): ImpostorSalaState {
	const r = mod.act(s, by, onTurn(s, move), ctx());
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)}`);
	return r.state;
}

const refused = (s: ImpostorSalaState, by: Viewer, move: Move) =>
	assert.equal(mod.act(s, by, onTurn(s, move), ctx()).ok, false, JSON.stringify(move));

/** O estado é JSON puro: o teste pode fixar quem é o impostor. */
const withImpostor = (s: ImpostorSalaState, id: string): ImpostorSalaState => ({ ...s, impostorId: id });

const keyOf = (s: ImpostorSalaState) => {
	assert.ok(s.pair?.fake);
	return pairKey(s.pair.real, s.pair.fake);
};

const fixtureKeys = data.pairs.map((p) => pairKey(p.a, p.b));

test('start sem ninguém de fora: conversa, rodada 1, impostor e quem começa entre os jogadores', () => {
	const s = start(['a', 'b', 'c']);
	assert.equal(s.phase, 'talking');
	assert.equal(s.round, 1);
	assert.equal(s.outId, null);
	assert.ok(s.impostorId !== null && ['a', 'b', 'c'].includes(s.impostorId));
	assert.ok(s.starterId !== null && ['a', 'b', 'c'].includes(s.starterId));
	assert.ok(s.pair);
	assert.notEqual(s.pair.real, s.pair.fake);
	assert.ok(fixtureKeys.includes(keyOf(s)));
	assert.deepEqual(s.used, [keyOf(s)]);
	assert.deepEqual(s.votes, {});
	assert.deepEqual(
		s.players,
		['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), left: false }))
	);
});

test('view: impostor e outro jogador recebem as mesmas chaves e só a palavra muda', () => {
	const s = start(['a', 'b', 'c']);
	assert.ok(s.impostorId && s.pair);
	const other = ['a', 'b', 'c'].find((id) => id !== s.impostorId) as string;
	const vi = mod.view(s, guest(s.impostorId));
	const vo = mod.view(s, guest(other));
	assert.deepEqual(Object.keys(vi).sort(), Object.keys(vo).sort());
	assert.deepEqual({ ...vi, myWord: null }, { ...vo, myWord: null });
	assert.equal(vi.myWord, s.pair.fake);
	assert.equal(vo.myWord, s.pair.real);
	assert.equal(vi.role, 'player');
	assert.equal(vo.role, 'player');
});

test('view: antes da revelação ninguém recebe par, impostor nem votos', () => {
	const s = start(['a', 'b', 'c']);
	assert.ok(s.pair?.fake);
	for (const id of ['a', 'b', 'c']) {
		const v = mod.view(s, guest(id));
		assert.equal(v.pair, null);
		assert.equal(v.impostorId, null);
		assert.equal(v.votes, null);
		if (id !== s.impostorId) assert.ok(!JSON.stringify(v).includes(s.pair.fake));
	}
});

test('view: quem não está na rodada só acompanha', () => {
	const v = mod.view(start(['a', 'b', 'c']), guest('z'));
	assert.equal(v.role, 'watching');
	assert.equal(v.myWord, null);
	assert.equal(v.pair, null);
	assert.equal(v.players.length, 3);
});

test('carry: rodada e turn sobem e par não repete até o baralho acabar', () => {
	const ids = ['a', 'b', 'c'];
	const r1 = start(ids);
	const r2 = start(ids, null, mod.carry(r1));
	const r3 = start(ids, null, mod.carry(r2));
	assert.deepEqual([r1.round, r2.round, r3.round], [1, 2, 3]);
	assert.equal(new Set([keyOf(r1), keyOf(r2), keyOf(r3)]).size, 3);
	assert.ok(r2.turn > r1.turn && r3.turn > r2.turn);
	const r4 = start(ids, null, mod.carry(r3));
	assert.equal(r4.round, 4);
	assert.equal(r4.used.length, 1);
	assert.ok(r4.turn > r3.turn);
});

test('parseSettings', () => {
	assert.deepEqual(mod.defaultSettings(), { outId: null, impostorKnows: false });
	assert.deepEqual(mod.parseSettings(undefined), { outId: null, impostorKnows: false });
	assert.deepEqual(mod.parseSettings({ outId: 'a' }), { outId: 'a', impostorKnows: false });
	assert.deepEqual(mod.parseSettings({ outId: null, impostorKnows: true }), { outId: null, impostorKnows: true });
	assert.equal(mod.parseSettings({ outId: null, impostorKnows: 'sim' }), null);
	assert.equal(mod.parseSettings({ outId: 3 }), null);
	assert.equal(mod.parseSettings({ outId: 'a', x: 1 }), null);
	assert.equal(mod.parseSettings('x'), null);
});

test('parseAction recusa lixo', () => {
	for (const raw of [
		{},
		null,
		{ type: 'vote', turn: 1 },
		{ type: 'vote', target: 'a', turn: '1' },
		{ type: 'deal', turn: 1, custom: { real: 'a' }, impostor: null },
		{ type: 'deal', turn: 1, custom: null, impostor: 3 },
		{ type: 'nada', turn: 1 }
	]) {
		assert.equal(mod.parseAction(raw), null, JSON.stringify(raw));
	}
	assert.deepEqual(mod.parseAction({ type: 'deal', turn: 1, custom: null, impostor: null }), {
		type: 'deal',
		turn: 1,
		custom: null,
		impostor: null
	});
	assert.deepEqual(mod.parseAction({ type: 'deal', turn: 1, custom: { real: 'A', fake: 'B' }, impostor: 'b' }), {
		type: 'deal',
		turn: 1,
		custom: { real: 'A', fake: 'B' },
		impostor: 'b'
	});
	assert.deepEqual(mod.parseAction({ type: 'vote', turn: 2, target: 'b' }), { type: 'vote', turn: 2, target: 'b' });
	assert.deepEqual(mod.parseAction({ type: 'open-vote', turn: 2 }), { type: 'open-vote', turn: 2 });
});

test('parseCarry devolve sempre null', () => {
	assert.equal(mod.parseCarry({ round: 1, turn: 1, used: [] }), null);
});


// Votação, saída e encerrar

/** Conversa com o impostor fixado em `impostor`; o anfitrião é 'a'. */
const talking = (ids: string[], impostor: string) => withImpostor(start(ids), impostor);
const voting = (ids: string[], impostor: string) => act(talking(ids, impostor), host('a'), { type: 'open-vote' });
const vote = (target: string): Move => ({ type: 'vote', target });

test('open-vote: só o anfitrião, só na conversa', () => {
	const s = talking(['a', 'b', 'c'], 'b');
	refused(s, guest('b'), { type: 'open-vote' });
	const v = act(s, host('a'), { type: 'open-vote' });
	assert.equal(v.phase, 'voting');
	assert.equal(v.turn, s.turn + 1);
	refused(v, host('a'), { type: 'open-vote' });
});

test('vote: pode votar em si mesmo e trocar o voto', () => {
	let s = voting(['a', 'b', 'c', 'd'], 'b');
	s = act(s, guest('a'), vote('a'));
	assert.deepEqual(s.votes, { a: 'a' });
	s = act(s, guest('a'), vote('b'));
	assert.deepEqual(s.votes, { a: 'b' });
	assert.equal(s.phase, 'voting');
});

test('vote: revela sozinho quando todos votam', () => {
	let s = voting(['a', 'b', 'c'], 'b');
	s = act(s, guest('a'), vote('b'));
	s = act(s, guest('b'), vote('c'));
	assert.equal(s.phase, 'voting');
	s = act(s, guest('c'), vote('b'));
	assert.equal(s.phase, 'reveal');
	assert.ok(mod.isOver(s));
});

test('vote: só quem está na rodada, em quem está na rodada, na votação', () => {
	const s = voting(['a', 'b', 'c'], 'b');
	refused(s, guest('a'), vote('z'));
	refused(s, guest('z'), vote('a'));
	refused(talking(['a', 'b', 'c'], 'b'), guest('a'), vote('b'));
});

test('reveal: só o anfitrião, na votação', () => {
	let s = voting(['a', 'b', 'c'], 'b');
	s = act(s, guest('b'), vote('a'));
	refused(s, guest('b'), { type: 'reveal' });
	refused(talking(['a', 'b', 'c'], 'b'), host('a'), { type: 'reveal' });
	const r = act(s, host('a'), { type: 'reveal' });
	assert.equal(r.phase, 'reveal');
	assert.equal(r.turn, s.turn + 1);
});

test('turn velho é recusado', () => {
	const s = talking(['a', 'b', 'c'], 'b');
	assert.equal(mod.act(s, host('a'), { type: 'open-vote', turn: s.turn - 1 }, ctx()).ok, false);
	const v = act(s, host('a'), { type: 'open-vote' });
	assert.equal(mod.act(v, guest('b'), { type: 'vote', target: 'a', turn: s.turn }, ctx()).ok, false);
});

test('view: voto próprio, quem já votou e nada mais', () => {
	const s = act(voting(['a', 'b', 'c'], 'b'), guest('a'), vote('b'));
	assert.equal(mod.view(s, guest('a')).myVote, 'b');
	const vc = mod.view(s, guest('c'));
	assert.equal(vc.myVote, null);
	assert.equal(vc.players.find((p) => p.id === 'a')?.voted, true);
	assert.equal(vc.players.find((p) => p.id === 'c')?.voted, false);
	assert.equal(vc.votes, null);
	assert.equal(vc.impostorId, null);
});

test('view na revelação mostra par, impostor e votos', () => {
	let s = voting(['a', 'b', 'c'], 'b');
	s = act(s, guest('a'), vote('b'));
	s = act(s, host('a'), { type: 'reveal' });
	const v = mod.view(s, guest('c'));
	assert.deepEqual(v.pair, s.pair);
	assert.equal(v.impostorId, 'b');
	assert.deepEqual(v.votes, { a: 'b' });
});

test('leave: apaga o voto de quem saiu e revela se o resto já votou', () => {
	let s = voting(['a', 'b', 'c', 'd'], 'a');
	s = act(s, guest('d'), vote('a'));
	s = mod.leave(s, 'd');
	assert.equal(Object.hasOwn(s.votes, 'd'), false);
	assert.equal(s.players.find((p) => p.id === 'd')?.left, true);
	assert.equal(s.phase, 'voting');
	refused(s, guest('b'), vote('d'));

	let t = voting(['a', 'b', 'c', 'd'], 'a');
	t = act(t, guest('a'), vote('b'));
	t = act(t, guest('b'), vote('a'));
	t = act(t, guest('c'), vote('a'));
	assert.equal(t.phase, 'voting');
	t = mod.leave(t, 'd');
	assert.equal(t.phase, 'reveal');
});

test('leave: impostor saindo revela na hora', () => {
	const s = mod.leave(talking(['a', 'b', 'c', 'd'], 'a'), 'a');
	assert.equal(s.phase, 'reveal');
	assert.equal(s.players.find((p) => p.id === 'a')?.left, true);
});

test('leave: sobrando menos de 3 com palavra revela', () => {
	assert.equal(mod.leave(talking(['a', 'b', 'c'], 'a'), 'b').phase, 'reveal');
	assert.equal(mod.leave(talking(['a', 'b', 'c', 'd'], 'a'), 'b').phase, 'talking');
});

test('leave depois da revelação só marca quem saiu', () => {
	const r = act(voting(['a', 'b', 'c'], 'b'), host('a'), { type: 'reveal' });
	const s = mod.leave(r, 'c');
	assert.equal(s.phase, 'reveal');
	assert.equal(s.players.find((p) => p.id === 'c')?.left, true);
});

test('finish: conversa e votação viram revelação', () => {
	assert.equal(mod.finish(talking(['a', 'b', 'c'], 'b')).phase, 'reveal');
	assert.equal(mod.finish(voting(['a', 'b', 'c'], 'b')).phase, 'reveal');
});

// Alguém fica de fora

const choosing = () => start(['a', 'b', 'c', 'd'], 'd');

test('start com alguém de fora: escolhendo, par só pra essa pessoa', () => {
	const s = choosing();
	assert.equal(s.phase, 'choosing');
	assert.equal(s.outId, 'd');
	assert.ok(s.pair?.fake);
	assert.equal(s.impostorId, null);
	assert.equal(s.used.length, 1);
	const vd = mod.view(s, guest('d'));
	assert.equal(vd.role, 'out');
	assert.deepEqual(vd.pair, s.pair);
	const va = mod.view(s, guest('a'));
	assert.equal(va.pair, null);
	assert.equal(va.myWord, null);
	assert.ok(!JSON.stringify(va).includes(s.pair.real));
	assert.ok(!JSON.stringify(va).includes(s.pair.fake));
});

test('start ignora quem fica de fora com menos de 4 ou fora da sala', () => {
	const three = start(['a', 'b', 'c'], 'c');
	assert.equal(three.phase, 'talking');
	assert.equal(three.outId, null);
	const unknown = start(['a', 'b', 'c', 'd'], 'z');
	assert.equal(unknown.phase, 'talking');
	assert.equal(unknown.outId, null);
});

test('draw: só quem está de fora; troca o par e consome o anterior', () => {
	const s = choosing();
	refused(s, guest('a'), { type: 'draw' });
	const t = act(s, guest('d'), { type: 'draw' });
	assert.notEqual(keyOf(t), keyOf(s));
	assert.equal(t.used.length, 2);
	assert.equal(t.turn, s.turn + 1);
});

test('draw com turn velho é recusado (toque duplo)', () => {
	const s = choosing();
	const t = act(s, guest('d'), { type: 'draw' });
	assert.equal(mod.act(t, guest('d'), { type: 'draw', turn: s.turn }, ctx()).ok, false);
});

test('deal com par sorteado e impostor escolhido', () => {
	const s = choosing();
	assert.ok(s.pair);
	const t = act(s, guest('d'), { type: 'deal', custom: null, impostor: 'b' });
	assert.equal(t.phase, 'talking');
	assert.equal(t.impostorId, 'b');
	assert.equal(t.turn, s.turn + 1);
	assert.equal(mod.view(t, guest('b')).myWord, s.pair.fake);
	assert.equal(mod.view(t, guest('a')).myWord, s.pair.real);
	assert.equal(mod.view(t, guest('d')).myWord, null);
	assert.equal(mod.view(t, guest('d')).impostorId, 'b');
	assert.equal(mod.view(t, guest('a')).impostorId, null);
	assert.ok(t.starterId !== null && ['a', 'b', 'c'].includes(t.starterId));
});

test('deal com par escrito: validado e sem mexer no baralho', () => {
	const s = choosing();
	const t = act(s, guest('d'), { type: 'deal', custom: { real: ' Messi ', fake: 'CR7' }, impostor: 'a' });
	assert.deepEqual(t.pair, { real: 'Messi', fake: 'CR7' });
	assert.deepEqual(t.used, s.used);
	refused(s, guest('d'), { type: 'deal', custom: { real: 'x', fake: 'X' }, impostor: null });
	refused(s, guest('d'), { type: 'deal', custom: null, impostor: 'd' });
	refused(s, guest('a'), { type: 'deal', custom: null, impostor: null });
	const drawn = act(s, guest('d'), { type: 'deal', custom: null, impostor: null });
	assert.ok(drawn.impostorId !== null && ['a', 'b', 'c'].includes(drawn.impostorId));
});

test('quem está de fora não vota nem é votado', () => {
	let s = act(choosing(), guest('d'), { type: 'deal', custom: null, impostor: 'b' });
	s = act(s, host('a'), { type: 'open-vote' });
	refused(s, guest('d'), vote('a'));
	refused(s, guest('a'), vote('d'));
	s = act(s, guest('a'), vote('b'));
	s = act(s, guest('b'), vote('c'));
	s = act(s, guest('c'), vote('b'));
	assert.equal(s.phase, 'reveal');
});

test('anfitrião de fora continua mandando na rodada', () => {
	let s = start(['a', 'b', 'c', 'd'], 'a');
	s = act(s, host('a'), { type: 'deal', custom: null, impostor: null });
	s = act(s, host('a'), { type: 'open-vote' });
	assert.equal(s.phase, 'voting');
	assert.equal(mod.view(s, host('a')).votes, null);
	s = act(s, guest('b'), vote('c'));
	assert.equal(mod.view(s, host('a')).votes, null);
	s = act(s, host('a'), { type: 'reveal' });
	assert.equal(s.phase, 'reveal');
});

test('cancel: quem está de fora ou anfitrião; rodada cancelada não conta', () => {
	const s = choosing();
	refused(s, guest('b'), { type: 'cancel' });
	const byOut = act(s, guest('d'), { type: 'cancel' });
	assert.equal(byOut.phase, 'cancelled');
	assert.ok(mod.isOver(byOut));
	assert.equal(mod.carry(byOut).round, s.round - 1);
	assert.ok(mod.carry(byOut).turn > s.turn);
	assert.equal(act(s, host('a'), { type: 'cancel' }).phase, 'cancelled');
	refused(act(s, guest('d'), { type: 'deal', custom: null, impostor: null }), host('a'), { type: 'cancel' });
});

test('leave em escolhendo: quem está de fora saindo cancela; sobrando menos de 3 cancela', () => {
	assert.equal(mod.leave(choosing(), 'd').phase, 'cancelled');
	const s = mod.leave(start(['a', 'b', 'c', 'd', 'e'], 'e'), 'a');
	assert.equal(s.phase, 'choosing');
	assert.equal(mod.leave(s, 'b').phase, 'cancelled');
});

test('deal recusado com menos de 3 recebendo palavra', () => {
	const s = { ...choosing(), players: choosing().players.map((p) => (p.id === 'a' ? { ...p, left: true } : p)) };
	refused(s, guest('d'), { type: 'deal', custom: null, impostor: null });
});

test('finish em escolhendo cancela', () => {
	assert.equal(mod.finish(choosing()).phase, 'cancelled');
});

// Impostor sabe que é o impostor

const knowing = (ids: string[], outId: string | null = null, carry?: ImpostorSalaCarry) =>
	start(ids, outId, carry, 7, true);

test('impostor sabe: só ele recebe o aviso, e sem palavra', () => {
	const s = withImpostor(knowing(['a', 'b', 'c']), 'b');
	assert.ok(s.pair);
	const vb = mod.view(s, guest('b'));
	assert.equal(vb.isImpostor, true);
	assert.equal(vb.impostorKnows, true);
	assert.equal(vb.myWord, null);
	for (const id of ['a', 'c']) {
		const v = mod.view(s, guest(id));
		assert.equal(v.isImpostor, false);
		assert.equal(v.impostorKnows, true);
		assert.equal(v.impostorId, null);
		assert.equal(v.myWord, s.pair.real);
	}
	assert.equal(mod.view(s, guest('z')).isImpostor, false);
});

test('impostor sabe: a palavra não chega ao celular dele antes da revelação', () => {
	let s = withImpostor(knowing(['a', 'b', 'c']), 'b');
	assert.ok(s.pair);
	const real = s.pair.real;
	assert.ok(!JSON.stringify(mod.view(s, guest('b'))).includes(real));
	s = act(s, host('a'), { type: 'open-vote' });
	assert.ok(!JSON.stringify(mod.view(s, guest('b'))).includes(real));
	s = act(s, host('a'), { type: 'reveal' });
	assert.deepEqual(mod.view(s, guest('b')).pair, { real, fake: null });
});

test('opção desligada: a visão do impostor não diz que é ele', () => {
	const v = mod.view(talking(['a', 'b', 'c'], 'b'), guest('b'));
	assert.equal(v.isImpostor, false);
	assert.equal(v.impostorKnows, false);
	assert.ok(v.myWord);
});

test('impostor sabe, com alguém de fora: uma palavra só, sorteada ou escrita', () => {
	const s = knowing(['a', 'b', 'c', 'd'], 'd');
	assert.equal(mod.view(s, guest('d')).pair?.fake, null);
	assert.equal(act(s, guest('d'), { type: 'draw' }).pair?.fake, null);
	const t = act(s, guest('d'), { type: 'deal', custom: { real: ' Messi ', fake: null }, impostor: 'b' });
	assert.deepEqual(t.pair, { real: 'Messi', fake: null });
	assert.equal(mod.view(t, guest('b')).isImpostor, true);
	assert.equal(mod.view(t, guest('b')).myWord, null);
	assert.equal(mod.view(t, guest('a')).myWord, 'Messi');
	refused(s, guest('d'), { type: 'deal', custom: { real: ' ', fake: null }, impostor: null });
	refused(s, guest('d'), { type: 'deal', custom: { real: 'Messi', fake: 'CR7' }, impostor: null });
	refused(choosing(), guest('d'), { type: 'deal', custom: { real: 'Messi', fake: null }, impostor: null });
	assert.ok(mod.parseAction({ type: 'deal', turn: 1, custom: { real: 'A', fake: null }, impostor: null }));
});

test('impostor sabe: cada palavra consome o par inteiro do baralho', () => {
	const ids = ['a', 'b', 'c'];
	const r1 = knowing(ids);
	const r2 = knowing(ids, null, mod.carry(r1));
	const r3 = start(ids, null, mod.carry(r2));
	assert.deepEqual([...r3.used].sort(), [...fixtureKeys].sort());
});
