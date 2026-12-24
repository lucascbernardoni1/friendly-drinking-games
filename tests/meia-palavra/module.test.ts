import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMeiaPalavraModule } from '#lib/games/meia-palavra/module.ts';
import { CLOSE_GRACE_MS, HOST_AWAY_MS } from '#lib/games/meia-palavra/timeline.ts';
import type {
	MeiaPalavraAction,
	MeiaPalavraData,
	MeiaPalavraState
} from '#lib/games/meia-palavra/types.ts';
import type { Viewer } from '#lib/sala/module.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

const phrase = (n: number, category: string) => ({
	id: `id-secreto-${n}`,
	category,
	start: `Começo ${n}`,
	answer: `gabarito numero ${'abcdefgh'[n]!.repeat(6)}`,
	accept: [`variante escondida ${'abcdefgh'[n]!.repeat(6)}`],
	source: `Origem oculta ${n}`
});
const data: MeiaPalavraData = {
	categories: [
		{ id: 'c1', name: 'Ditado popular', theme: 'letras' },
		{ id: 'c2', name: 'Filmes e séries', theme: 'cinema' }
	],
	phrases: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => phrase(n, n % 2 ? 'c1' : 'c2'))
};

const T0 = 1000;
const DEADLINE = T0 + 30000;
const mod = createMeiaPalavraModule(data);
const ctx = (now = T0) => ({ rng: createSeededRng(7), now });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(ids: string[], rounds = 5, carry: MeiaPalavraState['history'] | undefined = undefined) {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ rounds, seconds: 30 },
		{ ...ctx(), carry }
	);
}

type Move = MeiaPalavraAction extends infer A ? (A extends unknown ? Omit<A, 'turn'> : never) : never;
const run = (s: MeiaPalavraState, by: Viewer, move: Move, now = T0) =>
	mod.act(s, by, { ...move, turn: s.turn } as MeiaPalavraAction, ctx(now));

function act(s: MeiaPalavraState, by: Viewer, move: Move, now = T0): MeiaPalavraState {
	const r = run(s, by, move, now);
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)} (${r.ok ? '' : r.reason})`);
	return r.state;
}
const refused = (s: MeiaPalavraState, by: Viewer, move: Move, now = T0) =>
	assert.equal(run(s, by, move, now).ok, false, JSON.stringify(move));

const say = (text: string, auto = false): Move => ({ type: 'answer', text, auto });
const judge = (playerId: string, correct: boolean): Move => ({ type: 'judge', playerId, correct });
const current = (s: MeiaPalavraState) => data.phrases.find((p) => p.id === s.phraseId)!;
const right = (s: MeiaPalavraState) => say(current(s).answer);
const totals = (s: MeiaPalavraState) =>
	Object.fromEntries(mod.view(s, guest('a')).players.map((p) => [p.id, p.score]));

/** Rodada revelada: `a` acertou primeiro, `b` acertou depois, `c` errou. */
function revealed(ids = ['a', 'b', 'c'], rounds = 5): MeiaPalavraState {
	let s = start(ids, rounds);
	s = act(s, host('a'), right(s));
	s = act(s, guest('b'), right(s));
	return act(s, guest('c'), say('chute bem longe'));
}

test('começo: frase sorteada, tempo correndo e ninguém enviou', () => {
	const s = start(['a', 'b']);
	const v = mod.view(s, guest('a'));
	assert.equal(v.phase, 'writing');
	assert.deepEqual([v.round, v.totalRounds, v.openedAt, v.answerMs], [1, 5, T0, 30000]);
	assert.equal(v.phrase.start, current(s).start);
	assert.deepEqual(v.players.map((p) => p.sent), [false, false]);
	assert.equal(v.me, 'a');
});

test('revela quando todos enviaram: 3, 2 e 0, na ordem de chegada', () => {
	const s = revealed();
	const v = mod.view(s, guest('b'));
	assert.equal(v.phase, 'revealed');
	assert.deepEqual([v.phrase.answer, v.phrase.source], [current(s).answer, current(s).source]);
	assert.deepEqual(
		v.entries!.map((e) => [e.id, e.points, e.first, e.correct, e.total]),
		[
			['a', 3, true, true, 3],
			['b', 2, false, true, 2],
			['c', 0, false, false, 0]
		]
	);
	assert.deepEqual(totals(s), { a: 3, b: 2, c: 0 });
});

test('na revelação, quem acertou vem antes de quem errou, e quem não respondeu fecha a lista', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('c'), say('nada a ver com isso'));
	s = act(s, guest('b'), right(s));
	s = act(s, host('a'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	assert.deepEqual(
		mod.view(s, guest('a')).entries!.map((e) => [e.id, e.text === null]),
		[
			['b', false],
			['c', false],
			['a', true]
		]
	);
});

test('fim do tempo: fechar só depois da folga, por qualquer jogador', () => {
	const s = start(['a', 'b']);
	refused(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS - 1);
	refused(s, guest('x'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	const closed = act(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	assert.equal(closed.phase, 'revealed');
	refused(closed, guest('a'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
});

test('ninguém respondeu: todos com 0 e sem texto', () => {
	const s = act(start(['a', 'b']), guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	assert.deepEqual(
		mod.view(s, guest('a')).entries!.map((e) => [e.text, e.points, e.correct]),
		[
			[null, 0, false],
			[null, 0, false]
		]
	);
	assert.deepEqual(totals(s), { a: 0, b: 0 });
});

test('resposta que chega na folga, ou mandada pelo celular no fim do tempo, não leva o extra', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('b'), { ...right(s), auto: true } as Move, DEADLINE - 5);
	s = act(s, guest('c'), right(s), DEADLINE + 100);
	s = act(s, host('a'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	assert.deepEqual(totals(s), { a: 0, b: 2, c: 2 });
});

test('resposta depois da folga ou depois da revelação é recusada e nada muda', () => {
	const s = start(['a', 'b']);
	refused(s, guest('a'), right(s), DEADLINE + CLOSE_GRACE_MS + 1);
	const closed = act(s, guest('b'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	refused(closed, guest('a'), right(closed), DEADLINE + CLOSE_GRACE_MS);
});

test('uma tentativa por rodada; vazia não vale; texto limpo e cortado', () => {
	let s = start(['a', 'b']);
	refused(s, guest('a'), say('   '));
	refused(s, guest('x'), say('intruso'));
	s = act(s, guest('a'), say(`  oi   gente ${'x'.repeat(200)}`));
	refused(s, guest('a'), say('de novo'));
	const mine = mod.view(s, guest('a')).myAnswer!;
	assert.equal(mine.length, 80);
	assert.ok(mine.startsWith('oi gente x'));
	assert.equal(mod.view(s, guest('b')).myAnswer, null);
});

test('resposta só com emoji conta como enviada e errada', () => {
	let s = start(['a', 'b']);
	s = act(s, guest('a'), say('🤷'));
	s = act(s, guest('b'), right(s));
	const entry = mod.view(s, guest('a')).entries!.find((e) => e.id === 'a')!;
	assert.deepEqual([entry.text, entry.correct, entry.points], ['🤷', false, 0]);
});

test('anfitrião aceita e recusa: pontos e extra refeitos, com a marca da mesa', () => {
	let s = revealed();
	refused(s, guest('b'), judge('c', true));
	refused(s, host('a'), judge('z', true));
	s = act(s, host('a'), judge('c', true));
	assert.deepEqual(totals(s), { a: 3, b: 2, c: 2 });
	s = act(s, host('a'), judge('a', false));
	assert.deepEqual(totals(s), { a: 0, b: 3, c: 2 });
	const byTable = Object.fromEntries(mod.view(s, guest('b')).entries!.map((e) => [e.id, e.byTable]));
	assert.deepEqual(byTable, { a: true, b: false, c: true });
	s = act(act(s, host('a'), judge('a', true)), host('a'), judge('c', false));
	assert.deepEqual(totals(s), { a: 3, b: 2, c: 0 });
});

test('não dá para julgar antes da revelação nem quem não respondeu', () => {
	const s = act(start(['a', 'b']), guest('b'), say('oi'));
	refused(s, host('a'), judge('b', true));
	const closed = act(s, host('a'), { type: 'close' }, DEADLINE + CLOSE_GRACE_MS);
	refused(closed, host('a'), judge('a', true));
});

test('pular troca a frase, zera as respostas e o tempo, e não gasta rodada', () => {
	let s = act(start(['a', 'b']), guest('b'), say('oi'));
	refused(s, guest('b'), { type: 'skip' });
	const before = s;
	s = act(s, host('a'), { type: 'skip' }, 9000);
	assert.notEqual(s.phraseId, before.phraseId);
	assert.deepEqual([s.round, s.turn, s.openedAt, s.answers.length], [1, before.turn + 1, 9000, 0]);
	const stale = { ...say('atrasada'), turn: before.turn } as MeiaPalavraAction;
	assert.equal(mod.act(s, guest('b'), stale, ctx(9000)).ok, false);
	refused(revealed(), host('a'), { type: 'skip' });
});

test('próxima frase: soma os pontos, e o segundo toque não passa outra rodada', () => {
	const s = revealed();
	const next = act(s, host('a'), { type: 'next' }, 50000);
	assert.deepEqual([next.phase, next.round, next.openedAt], ['writing', 2, 50000]);
	assert.notEqual(next.phraseId, s.phraseId);
	assert.deepEqual(totals(next), { a: 3, b: 2, c: 0 });
	const second = { type: 'next', turn: s.turn } as const;
	assert.equal(mod.act(next, host('a'), second, ctx(50001)).ok, false);
	refused(next, host('a'), { type: 'next' }, 50001);
});

test('outro jogador passa a rodada só 30s depois da revelação', () => {
	const s = revealed();
	refused(s, guest('b'), { type: 'next' }, T0 + HOST_AWAY_MS - 1);
	refused(s, guest('x'), { type: 'next' }, T0 + HOST_AWAY_MS);
	assert.equal(act(s, guest('b'), { type: 'next' }, T0 + HOST_AWAY_MS).round, 2);
});

test('acaba depois da última rodada, com a soma de todas', () => {
	let s = revealed(['a', 'b', 'c'], 5);
	for (let round = 2; round <= 5; round++) {
		s = act(s, host('a'), { type: 'next' });
		assert.equal(mod.isOver(s), false);
		s = act(s, guest('b'), right(s));
		s = act(s, host('a'), right(s));
		s = act(s, guest('c'), say('errei de novo'));
	}
	s = act(s, host('a'), { type: 'next' });
	assert.equal(mod.isOver(s), true);
	assert.deepEqual(totals(s), { a: 3 + 4 * 2, b: 2 + 4 * 3, c: 0 });
	assert.equal(mod.view(s, guest('a')).entries, null);
	refused(s, host('a'), { type: 'next' });
});

test('encerrar: na escrita descarta a rodada aberta; na revelação os pontos contam', () => {
	const open = act(act(revealed(), host('a'), { type: 'next' }), guest('b'), say('oi'));
	assert.deepEqual(totals(mod.finish(open)), { a: 3, b: 2, c: 0 });
	const closed = mod.finish(revealed());
	assert.equal(mod.isOver(closed), true);
	assert.deepEqual(totals(closed), { a: 3, b: 2, c: 0 });
});

test('quem sai para de contar; os que restam fecham a rodada na hora', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, host('a'), right(s));
	s = act(s, guest('b'), say('oi'));
	s = mod.leave(s, 'c');
	assert.equal(s.phase, 'writing');
	s = act(s, guest('b'), { type: 'close' }, T0 + 10);
	assert.deepEqual(mod.view(s, guest('a')).entries!.map((e) => e.id), ['a', 'b']);
	const gone = mod.view(s, guest('a')).players.find((p) => p.id === 'c')!;
	assert.deepEqual([gone.left, gone.score], [true, 0]);
	refused(s, guest('c'), { type: 'next' }, T0 + HOST_AWAY_MS * 2);
});

test('quem sai na escrita leva a resposta junto; na revelação, os pontos ficam', () => {
	const writing = mod.leave(act(start(['a', 'b', 'c']), guest('c'), say('oi')), 'c');
	assert.equal(writing.answers.length, 0);
	const after = mod.leave(revealed(), 'b');
	assert.equal(after.phase, 'revealed');
	assert.deepEqual(totals(act(after, host('a'), { type: 'next' })), { a: 3, b: 2, c: 0 });
});

test('sobrou uma pessoa: acaba, sem perder os pontos da rodada revelada', () => {
	assert.equal(mod.isOver(mod.leave(start(['a', 'b']), 'b')), true);
	const s = mod.leave(mod.leave(revealed(), 'b'), 'c');
	assert.equal(mod.isOver(s), true);
	assert.deepEqual(totals(s), { a: 3, b: 2, c: 0 });
	assert.equal(mod.leave(s, 'a'), s);
});

test('anfitrião sai na revelação: quem herda o posto julga e passa', () => {
	const s = mod.leave(revealed(), 'a');
	const judged = act(s, host('b'), judge('c', true));
	assert.equal(totals(judged).c, 2);
	assert.equal(act(judged, host('b'), { type: 'next' }).round, 2);
});

test('na escrita, nada da resposta nem do que os outros mandaram sai do servidor', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('b'), say('palpite da bia'));
	s = act(s, guest('c'), { ...right(s) });
	const p = current(s);
	for (const who of [host('a'), guest('b'), guest('x')]) {
		const json = JSON.stringify(mod.view(s, who));
		for (const secret of [p.answer, p.accept![0]!, p.source!, p.id, 'correct', 'matched']) {
			assert.equal(json.includes(secret), false, `${who.id} recebeu "${secret}"`);
		}
		assert.equal(json.includes('palpite da bia'), who.id === 'b');
	}
	assert.deepEqual(
		mod.view(s, host('a')).players.map((x) => [x.id, x.sent]),
		[
			['a', false],
			['b', true],
			['c', true]
		]
	);
});

test('histórico: só para o anfitrião, só depois da revelação, e evita repetir entre partidas', () => {
	const s = revealed();
	assert.deepEqual(mod.view(s, host('a')).history, s.history);
	assert.equal('history' in mod.view(s, guest('b')), false);
	const carry = mod.carry(s);
	const again = start(['a', 'b'], 5, carry);
	assert.ok(!carry.used.includes(again.phraseId));
	const used = data.phrases.slice(1).map((p) => p.id);
	assert.equal(start(['a', 'b'], 5, { used, cycle: [] }).phraseId, data.phrases[0]!.id);
	const allUsed = data.phrases.map((p) => p.id);
	assert.equal(start(['a', 'b'], 5, { used: allUsed, cycle: [] }).restarted, true);
});

test('escolhas da partida: só as opções da tela', () => {
	assert.deepEqual(mod.defaultSettings(), { rounds: 10, seconds: 30 });
	assert.deepEqual(mod.parseSettings({ rounds: 20, seconds: 60 }), { rounds: 20, seconds: 60 });
	for (const bad of [
		undefined,
		null,
		[],
		{},
		{ rounds: 10 },
		{ rounds: 7, seconds: 30 },
		{ rounds: 10, seconds: 31 },
		{ rounds: '10', seconds: 30 },
		{ rounds: 10, seconds: 30, extra: 1 }
	]) {
		assert.equal(mod.parseSettings(bad), null, JSON.stringify(bad));
	}
});

test('ações da rede: forma conferida', () => {
	assert.deepEqual(mod.parseAction({ type: 'answer', text: 'oi', auto: true, turn: 1 }), {
		type: 'answer',
		text: 'oi',
		auto: true,
		turn: 1
	});
	assert.deepEqual(mod.parseAction({ type: 'judge', playerId: 'a', correct: false, turn: 2 }), {
		type: 'judge',
		playerId: 'a',
		correct: false,
		turn: 2
	});
	for (const type of ['close', 'skip', 'next']) {
		assert.deepEqual(mod.parseAction({ type, turn: 3 }), { type, turn: 3 });
	}
	for (const bad of [
		null,
		'next',
		{ type: 'next' },
		{ type: 'next', turn: 1.5 },
		{ type: 'nada', turn: 1 },
		{ type: 'answer', text: 5, auto: false, turn: 1 },
		{ type: 'answer', text: 'oi', turn: 1 },
		{ type: 'judge', playerId: 'a', turn: 1 },
		{ type: 'judge', correct: true, turn: 1 }
	]) {
		assert.equal(mod.parseAction(bad), null, JSON.stringify(bad));
	}
});

test('histórico vindo do celular: guarda só frase e categoria que existem', () => {
	assert.deepEqual(
		mod.parseCarry({ used: ['id-secreto-1', 'sumiu', 5], cycle: ['c1', 'nada'] }),
		{ used: ['id-secreto-1'], cycle: ['c1'] }
	);
	for (const bad of [null, [], {}, { used: [] }, { used: 'a', cycle: [] }]) assert.equal(mod.parseCarry(bad), null);
});

test('o estado é JSON puro', () => {
	for (const s of [start(['a', 'b']), revealed(), mod.finish(revealed())]) {
		assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
	}
});
