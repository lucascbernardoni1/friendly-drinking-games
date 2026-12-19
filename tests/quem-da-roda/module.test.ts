import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createQuemDaRodaModule } from '#lib/games/quem-da-roda/module.ts';
import type { QuemDaRodaAction, QuemDaRodaData, QuemDaRodaState } from '#lib/games/quem-da-roda/types.ts';
import type { Viewer } from '#lib/sala/module.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

const data: QuemDaRodaData = {
	prompts: [
		{ id: 'l1', level: 'leve', text: 'Leve um?' },
		{ id: 'l2', level: 'leve', text: 'Leve dois?' },
		{ id: 'p1', level: 'picante', text: 'Picante um?' },
		{ id: 'p2', level: 'picante', text: 'Picante dois?' }
	]
};

const mod = createQuemDaRodaModule(data);
const ctx = (seed = 7) => ({ rng: createSeededRng(seed), now: 0 });
const host = (id: string): Viewer => ({ id, isHost: true });
const guest = (id: string): Viewer => ({ id, isHost: false });

function start(ids: string[], level: 'tudo' | 'leve' | 'picante' = 'tudo', seed = 7): QuemDaRodaState {
	return mod.start(
		ids.map((id) => ({ id, name: id.toUpperCase() })),
		{ level },
		{ ...ctx(seed), carry: undefined }
	);
}

type Move = { type: 'vote'; targetId: string } | { type: 'reveal' } | { type: 'skip' } | { type: 'next' };
const onTurn = (s: QuemDaRodaState, move: Move): QuemDaRodaAction => ({ ...move, turn: s.turn });

function act(s: QuemDaRodaState, by: Viewer, move: Move, seed = 7): QuemDaRodaState {
	const r = mod.act(s, by, onTurn(s, move), ctx(seed));
	assert.ok(r.ok, `ação recusada: ${JSON.stringify(move)} (${r.ok ? '' : r.reason})`);
	return r.state;
}

const refused = (s: QuemDaRodaState, by: Viewer, move: Move) =>
	assert.equal(mod.act(s, by, onTurn(s, move), ctx()).ok, false, JSON.stringify(move));

test('start: 3 vidas, voting, respeita filtro de clima', () => {
	const s = start(['a', 'b', 'c'], 'picante');
	assert.equal(s.phase, 'voting');
	assert.equal(s.round, 1);
	assert.equal(s.players.every((p) => p.lives === 3), true);
	const prompt = data.prompts.find((p) => p.id === s.promptId);
	assert.equal(prompt?.level, 'picante');
});

test('view em voting esconde votos alheios; só devolve myVote para quem votou', () => {
	let s = start(['a', 'b', 'c']);
	s = act(s, guest('a'), { type: 'vote', targetId: 'b' });

	const vA = mod.view(s, guest('a'));
	assert.equal(vA.myVote, 'b');
	assert.equal(vA.result, null);

	const vB = mod.view(s, guest('b'));
	assert.equal(vB.myVote, null);
	assert.equal(vB.result, null);
	assert.deepEqual(
		vB.players.map((p) => p.voted),
		[true, false, false]
	);
	// Não há objeto de votos exposto na visão de B
	assert.equal('votes' in vB, false);
});

test('último voto revela, tira vida de quem votou fora da maioria e abre votos na revelação', () => {
	let s = start(['a', 'b', 'c']);
	refused(s, guest('z'), { type: 'vote', targetId: 'a' });
	refused(s, guest('a'), { type: 'vote', targetId: 'z' });

	// Pode votar em si mesmo!
	s = act(s, guest('a'), { type: 'vote', targetId: 'a' });
	refused(s, guest('a'), { type: 'vote', targetId: 'b' });
	s = act(s, guest('b'), { type: 'vote', targetId: 'a' });
	assert.equal(s.phase, 'voting');
	s = act(s, guest('c'), { type: 'vote', targetId: 'b' });

	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.result?.majorityTargetIds, ['a']);
	assert.deepEqual(s.result?.losers, ['c']);
	assert.deepEqual(
		s.players.map((p) => p.lives),
		[3, 3, 2]
	);

	const v = mod.view(s, guest('c'));
	assert.deepEqual(v.result?.tallies[0]?.voterNames, ['A', 'B']);
	assert.deepEqual(v.result?.tallies[1]?.voterNames, ['C']);
});

test('eliminado vira júri, continua votando e pode desempatar o 1x1 até acabar', () => {
	let s = start(['a', 'b', 'c']);
	s = {
		...s,
		players: s.players.map((p) =>
			p.id === 'c' ? { ...p, lives: 0, eliminatedRound: 1 } : { ...p, lives: 1 }
		)
	};
	// C (júri) vota junto com A em B -> B zera vidas!
	s = act(s, guest('a'), { type: 'vote', targetId: 'b' });
	s = act(s, guest('b'), { type: 'vote', targetId: 'a' });
	assert.equal(s.phase, 'voting'); // ainda falta C (júri) votar
	s = act(s, guest('c'), { type: 'vote', targetId: 'b' });

	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.result?.losers, ['b']);
	assert.equal(s.players.find((p) => p.id === 'b')?.lives, 0);
	assert.equal(s.players.find((p) => p.id === 'b')?.eliminatedRound, 1);

	refused(s, guest('b'), { type: 'next' });
	s = act(s, host('a'), { type: 'next' });
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);
});

test('skip, reveal antecipado e recusa de turn antigo', () => {
	let s = start(['a', 'b', 'c']);
	const before = s.promptId;
	const staleTurn = s.turn;
	refused(s, guest('b'), { type: 'skip' });
	s = act(s, host('a'), { type: 'skip' }, 15);
	assert.notEqual(s.promptId, before);
	assert.equal(s.round, 1);
	assert.equal(mod.act(s, guest('b'), { type: 'vote', targetId: 'a', turn: staleTurn }, ctx()).ok, false);

	s = act(s, guest('a'), { type: 'vote', targetId: 'b' });
	s = act(s, guest('b'), { type: 'vote', targetId: 'b' });
	refused(s, guest('b'), { type: 'reveal' });
	s = act(s, host('a'), { type: 'reveal' });
	assert.equal(s.phase, 'revealed');
	assert.deepEqual(s.result?.losers, ['c']);
	assert.deepEqual(s.result?.missingIds, ['c']);
});

test('leave: com 4 jogadores revela se o resto votou; caindo pra menos de 3 ativos encerra', () => {
	let s = start(['a', 'b', 'c', 'd']);
	s = act(s, guest('a'), { type: 'vote', targetId: 'b' });
	s = act(s, guest('b'), { type: 'vote', targetId: 'b' });
	s = act(s, guest('c'), { type: 'vote', targetId: 'a' });
	s = mod.leave(s, 'd');
	assert.equal(s.phase, 'revealed');
	assert.equal(s.players.find((p) => p.id === 'd')?.left, true);

	// Mais um saindo deixa só 2 ativos (< MIN_PLAYERS) -> fim imediato
	s = mod.leave(s, 'c');
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);
});

test('finish encerra direto e carry evita repetir pergunta na partida seguinte', () => {
	let s = start(['a', 'b', 'c'], 'leve');
	const firstPrompt = s.promptId;
	s = mod.finish(s);
	assert.equal(s.phase, 'end');
	assert.equal(mod.isOver(s), true);

	const carried = mod.carry(s);
	assert.deepEqual(carried.used, [firstPrompt]);
	const next = mod.start(
		[
			{ id: 'a', name: 'A' },
			{ id: 'b', name: 'B' },
			{ id: 'c', name: 'C' }
		],
		{ level: 'leve' },
		{ ...ctx(7), carry: carried }
	);
	assert.notEqual(next.promptId, firstPrompt);
});

test('parseSettings / parseAction / parseCarry validam entradas da rede', () => {
	assert.deepEqual(mod.defaultSettings(), { level: 'tudo' });
	assert.deepEqual(mod.parseSettings(undefined), { level: 'tudo' });
	assert.deepEqual(mod.parseSettings({ level: 'leve' }), { level: 'leve' });
	assert.deepEqual(mod.parseSettings({ level: 'picante' }), { level: 'picante' });
	for (const bad of [null, {}, { level: 'pesado' }, { level: 'tudo', extra: 1 }]) {
		assert.equal(mod.parseSettings(bad), null, JSON.stringify(bad));
	}

	assert.deepEqual(mod.parseAction({ type: 'vote', targetId: 'p1', turn: 1 }), {
		type: 'vote',
		targetId: 'p1',
		turn: 1
	});
	assert.deepEqual(mod.parseAction({ type: 'reveal', turn: 1 }), { type: 'reveal', turn: 1 });
	assert.deepEqual(mod.parseAction({ type: 'skip', turn: 2 }), { type: 'skip', turn: 2 });
	assert.deepEqual(mod.parseAction({ type: 'next', turn: 3 }), { type: 'next', turn: 3 });
	for (const bad of [
		null,
		'vote',
		{ type: 'vote', targetId: '', turn: 1 },
		{ type: 'vote', targetId: 1, turn: 1 },
		{ type: 'vote', targetId: 'p1' },
		{ type: 'next', turn: 1.5 },
		{ type: 'outro', turn: 1 }
	]) {
		assert.equal(mod.parseAction(bad), null, JSON.stringify(bad));
	}
	assert.equal(mod.parseCarry({ used: ['l1'] }), null);
});
