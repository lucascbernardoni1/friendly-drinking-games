import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTarjaPretaModule } from '#lib/games/tarja-preta/module.ts';
import { tokenizeClue } from '#lib/games/tarja-preta/rules.ts';
import { CLOSE_GRACE_MS, HOST_AWAY_MS } from '#lib/games/tarja-preta/timeline.ts';
import type { TarjaPretaData, TarjaPretaState } from '#lib/games/tarja-preta/types.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';

const TEST_DATA: TarjaPretaData = {
	categories: [
		{ id: 'personagens', name: 'Personagens', theme: 'personagens' },
		{ id: 'comidas', name: 'Comidas', theme: 'comida' }
	],
	items: [
		{
			id: 'chaves',
			category: 'personagens',
			answer: 'Chaves',
			accept: ['El Chavo'],
			clue: 'Garoto órfão que mora num barril numa vila mexicana e sonha com sanduíche de presunto.'
		},
		{
			id: 'feijoada',
			category: 'comidas',
			answer: 'Feijoada',
			clue: 'Prato brasileiro de sábado com grãos pretos, carnes de porco, couve refogada, farofa e laranja.'
		},
		{
			id: 'batman',
			category: 'personagens',
			answer: 'Batman',
			clue: 'Bilionário órfão veste capa preta de morcego e patrulha Gotham sem ter superpoderes.'
		},
		{
			id: 'coxinha',
			category: 'comidas',
			answer: 'Coxinha',
			clue: 'Salgado frito em formato de gota com massa de batata recheada de frango desfiado.'
		}
	]
};

const PLAYERS = [
	{ id: 'p1', name: 'Ana' },
	{ id: 'p2', name: 'Beto' },
	{ id: 'p3', name: 'Carla' }
];

const PLAYERS_4 = [...PLAYERS, { id: 'p4', name: 'Diego' }];

function hostOf(id: string) {
	return { id, isHost: id === 'p1' };
}

function itemFor(state: TarjaPretaState) {
	const item = TEST_DATA.items.find((i) => i.id === state.itemId);
	assert.ok(item);
	return item;
}

function censorIds(state: TarjaPretaState): string[] {
	return state.players.filter((p) => !p.left && p.id !== state.detectiveId).map((p) => p.id);
}

/** Oculta tudo exceto `keepCount` palavras no fim da pista. */
function hideAllBut(wordCount: number, keepCount: number): number[] {
	return Array.from({ length: wordCount - keepCount }, (_, i) => i);
}

test('fluxo completo: leilão reverso, cascata de 2ª chance, revelação, juiz e fim de partida', () => {
	const mod = createTarjaPretaModule(TEST_DATA);
	const rng = createSeededRng(42);
	let state = mod.start(PLAYERS, { laps: 1, seconds: 30 }, { rng, now: 1000, carry: undefined });

	assert.equal(state.phase, 'censoring');
	assert.equal(state.totalRounds, 3);
	// Estado é JSON puro.
	assert.deepEqual(JSON.parse(JSON.stringify(state)), state);

	// Rodada 1: censorA deixa 2 palavras (mais ousado), censorB deixa 5 palavras.
	const item1 = itemFor(state);
	const words1 = tokenizeClue(item1.clue);
	const [cA, cB] = censorIds(state);
	const det1 = state.detectiveId;

	const rA = mod.act(
		state,
		hostOf(cA!),
		{ type: 'censor', hidden: hideAllBut(words1.length, 2), auto: false, turn: state.turn },
		{ rng, now: 5000 }
	);
	assert.equal(rA.ok, true);
	state = rA.state;
	assert.equal(state.phase, 'censoring');

	const rB = mod.act(
		state,
		hostOf(cB!),
		{ type: 'censor', hidden: hideAllBut(words1.length, 5), auto: false, turn: state.turn },
		{ rng, now: 6000 }
	);
	assert.equal(rB.ok, true);
	state = rB.state;
	// Todos os censores travaram → abre palpite com cA (mais ousado).
	assert.equal(state.phase, 'guessing');
	assert.equal(state.stage, 0);
	assert.equal(state.cascade[0]?.id, cA);
	assert.equal(state.cascade[1]?.id, cB);

	// Detetive erra na 1ª tentativa → cascata abre 2ª chance com cB!
	const g1 = mod.act(
		state,
		hostOf(det1),
		{ type: 'guess', text: 'palpite totalmente errado', stage: 0, turn: state.turn },
		{ rng, now: 10000 }
	);
	assert.equal(g1.ok, true);
	state = g1.state;
	assert.equal(state.phase, 'guessing');
	assert.equal(state.stage, 1);

	// Detetive acerta na 2ª chance!
	const g2 = mod.act(
		state,
		hostOf(det1),
		{ type: 'guess', text: item1.answer, stage: 1, turn: state.turn },
		{ rng, now: 14000 }
	);
	assert.equal(g2.ok, true);
	state = g2.state;
	assert.equal(state.phase, 'revealed');

	const revView = mod.view(state, hostOf('p1'));
	// cA levou -1, det1 levou +1, cB (5 palavras → risco 0) levou +1.
	assert.deepEqual(revView.roundDeltas, { [cA!]: -1, [det1]: 1, [cB!]: 1 });
	assert.equal(revView.gallery?.length, 2);
	assert.equal(revView.gallery?.[0]?.censorId, cA);

	// Anfitrião aceita retroativamente a 1ª tentativa → cA vira +4, det1 vira +2, cB fica 0 (anulada).
	const judged = mod.act(
		state,
		hostOf('p1'),
		{ type: 'judge', stage: 0, correct: true, turn: state.turn },
		{ rng, now: 16000 }
	);
	assert.equal(judged.ok, true);
	state = judged.state;
	const judgedView = mod.view(state, hostOf('p1'));
	assert.deepEqual(judgedView.roundDeltas, { [det1]: 2, [cA!]: 4 });
	assert.equal(judgedView.attempts[1]?.superseded, true);

	// Judge na 2ª tentativa anulada é recusado enquanto a 1ª estiver aceita.
	assert.equal(
		mod.act(state, hostOf('p1'), { type: 'judge', stage: 1, correct: false, turn: state.turn }, { rng, now: 16500 }).ok,
		false
	);

	// Avança rodadas 2 e 3 até o fim.
	for (let r = 2; r <= 3; r++) {
		const nextRes = mod.act(state, hostOf('p1'), { type: 'next', turn: state.turn }, { rng, now: 20000 * r });
		assert.equal(nextRes.ok, true);
		state = nextRes.state;
		assert.equal(state.round, r);
		assert.equal(state.phase, 'censoring');

		const item = itemFor(state);
		const words = tokenizeClue(item.clue);
		const [x, y] = censorIds(state);
		const res1 = mod.act(
			state,
			hostOf(x!),
			{ type: 'censor', hidden: hideAllBut(words.length, 3), auto: false, turn: state.turn },
			{ rng, now: 20000 * r + 1000 }
		);
		assert.equal(res1.ok, true);
		state = res1.state;
		const res2 = mod.act(
			state,
			hostOf(y!),
			{ type: 'censor', hidden: hideAllBut(words.length, 6), auto: false, turn: state.turn },
			{ rng, now: 20000 * r + 2000 }
		);
		assert.equal(res2.ok, true);
		state = res2.state;
		const guessRes = mod.act(
			state,
			hostOf(state.detectiveId),
			{ type: 'guess', text: item.answer, stage: 0, turn: state.turn },
			{ rng, now: 20000 * r + 4000 }
		);
		assert.equal(guessRes.ok, true);
		state = guessRes.state;
		assert.equal(state.phase, 'revealed');
		// Quando acerta de 1ª, o 2º censor da galeria NÃO recebe selectedStage = 1 ("foi 2ª").
		const roundGallery = mod.view(state, hostOf('p1')).gallery ?? [];
		assert.equal(roundGallery.find((g) => g.censorId === x)?.selectedStage, 0);
		assert.equal(roundGallery.find((g) => g.censorId === y)?.selectedStage, null);
	}

	const endRes = mod.act(state, hostOf('p1'), { type: 'next', turn: state.turn }, { rng, now: 90000 });
	assert.equal(endRes.ok, true);
	state = endRes.state;
	assert.equal(mod.isOver(state), true);
	assert.equal(mod.carry(state).used.length, 3);
	// Em `end`, nenhum jogador recebe `answer` da última rodada.
	for (const p of PLAYERS) {
		assert.equal(mod.view(state, hostOf(p.id)).answer, null);
	}
});

test('segurança: nenhum segredo vaza no snapshot do Detetive (inclusive se anfitrião), espectador, quem saiu ou outros censores', () => {
	const mod = createTarjaPretaModule(TEST_DATA);
	const rng = createSeededRng(7);
	let state = mod.start(PLAYERS_4, { laps: 1, seconds: 30 }, { rng, now: 1000, carry: undefined });
	const item = itemFor(state);
	const words = tokenizeClue(item.clue);
	const [cA, cB, cOut] = censorIds(state);
	const det = state.detectiveId;

	// Em censoring: Detetive (mesmo como anfitrião!) e espectador não recebem resposta, history nem palavras.
	const detHostCensorView = mod.view(state, { id: det, isHost: true });
	const specCensorView = mod.view(state, { id: 'espectador', isHost: false });
	for (const v of [detHostCensorView, specCensorView]) {
		assert.equal(v.answer, null);
		assert.equal(v.clueWords, null);
		assert.equal(v.note, null);
		assert.equal(v.gallery, null);
		assert.equal(v.history, undefined);
		const json = JSON.stringify(v).toLowerCase();
		assert.equal(json.includes(item.answer.toLowerCase()), false, 'vazou resposta na censura');
		assert.equal(json.includes(item.id.toLowerCase()), false, 'vazou itemId na censura');
	}

	// Jogador censor que saiu (left: true) perde acesso ao segredo.
	state = mod.leave(state, cOut!);
	const leftView = mod.view(state, { id: cOut!, isHost: false });
	assert.equal(leftView.answer, null);
	assert.equal(leftView.clueWords, null);

	// cA envia; cB NÃO vê myHidden de cA nem quantas palavras cA ocultou.
	const hiddenA = hideAllBut(words.length, 2);
	const censoringTurn = state.turn;
	const resA = mod.act(
		state,
		hostOf(cA!),
		{ type: 'censor', hidden: hiddenA, auto: false, turn: censoringTurn },
		{ rng, now: 3000 }
	);
	assert.equal(resA.ok, true);
	state = resA.state;

	const cBView = mod.view(state, hostOf(cB!));
	assert.equal(cBView.myHidden, null);
	assert.equal(cBView.gallery, null);
	assert.equal(cBView.players.find((p) => p.id === cA)?.sent, true);

	// cB envia → entra em guessing e incrementa `turn` (evita corrida com skip de censoring).
	const resB = mod.act(
		state,
		hostOf(cB!),
		{ type: 'censor', hidden: hideAllBut(words.length, 5), auto: false, turn: censoringTurn },
		{ rng, now: 4000 }
	);
	assert.equal(resB.ok, true);
	state = resB.state;
	assert.equal(state.turn, censoringTurn + 1);
	assert.equal(
		mod.act(state, hostOf('p1'), { type: 'skip', turn: censoringTurn }, { rng, now: 4100 }).ok,
		false,
		'skip com turn da censura deve ser recusado em guessing'
	);

	// Em guessing: Detetive (mesmo como anfitrião!), espectador e ex-jogador NÃO recebem resposta, history nem texto oculto.
	const detHostGuessView = mod.view(state, { id: det, isHost: true });
	const specGuessView = mod.view(state, { id: 'espectador', isHost: false });
	const leftGuessView = mod.view(state, { id: cOut!, isHost: false });
	const hiddenWords = hiddenA.map((i) => words[i]!);

	for (const v of [detHostGuessView, specGuessView, leftGuessView]) {
		assert.equal(v.answer, null);
		assert.equal(v.clueWords, null);
		assert.equal(v.history, undefined);
		assert.ok(v.activeDossier);
		for (const idx of hiddenA) {
			assert.equal(v.activeDossier.tokens[idx]?.text, null);
			assert.equal(v.activeDossier.tokens[idx]?.redacted, true);
		}
		const payload = JSON.stringify(v);
		assert.equal(payload.toLowerCase().includes(item.answer.toLowerCase()), false, 'vazou resposta no palpite');
		assert.equal(payload.toLowerCase().includes(item.id.toLowerCase()), false, 'vazou itemId/history no palpite');
		for (const secretWord of hiddenWords) {
			if (secretWord.length >= 5) {
				assert.equal(payload.includes(secretWord), false, `vazou palavra censurada "${secretWord}"`);
			}
		}
	}
});

test('adversarial: rejeita ações inválidas, atrasadas, fora de papel e entradas maliciosas', () => {
	const mod = createTarjaPretaModule(TEST_DATA);
	const rng = createSeededRng(99);
	let state = mod.start(PLAYERS, { laps: 1, seconds: 30 }, { rng, now: 1000, carry: undefined });
	const words = tokenizeClue(itemFor(state).clue);
	const [cA, cB] = censorIds(state);
	const det = state.detectiveId;

	// parseSettings: rejeita chaves extras, protótipo e valores fora da lista.
	assert.equal(mod.parseSettings({ laps: 1, seconds: 30, extra: 1 }), null);
	assert.equal(mod.parseSettings({ laps: 99, seconds: 30 }), null);
	assert.equal(mod.parseSettings({ laps: 1, seconds: 15 }), null);
	assert.equal(mod.parseSettings(null), null);

	// parseCarry: limpa ids desconhecidos, deduplica e recusa arrays gigantes.
	assert.deepEqual(mod.parseCarry({ used: ['chaves', 'chaves', 'inexistente', 123], cycle: ['comidas', 'comidas', 'x'] }), {
		used: ['chaves'],
		cycle: ['comidas']
	});
	assert.equal(mod.parseCarry({ used: Array(100).fill('chaves'), cycle: [] }), null);

	// parseAction: rejeita payloads maliciosos/malformados e textos gigantes.
	assert.equal(mod.parseAction(null), null);
	assert.equal(mod.parseAction({ type: 'guess', text: 'a'.repeat(500), stage: 0, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'censor', hidden: [0], auto: false, turn: -1 }), null);
	assert.equal(mod.parseAction({ type: 'censor', hidden: [0], auto: false, turn: 1.5 }), null);
	assert.equal(mod.parseAction({ type: 'censor', hidden: [], auto: false, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'censor', hidden: [Number.NaN], auto: false, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'censor', hidden: Array(100).fill(0), auto: false, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'guess', text: 'x', stage: 2, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'giveUp', stage: -1, turn: 1 }), null);
	assert.equal(mod.parseAction({ type: 'judge', stage: 0, correct: 'yes', turn: 1 }), null);

	// Detetive não pode censurar.
	assert.equal(
		mod.act(state, hostOf(det), { type: 'censor', hidden: [0], auto: false, turn: state.turn }, { rng, now: 2000 }).ok,
		false
	);
	// Censor não pode ocultar todas as palavras nem índice fora do tamanho da pista.
	assert.equal(
		mod.act(
			state,
			hostOf(cA!),
			{ type: 'censor', hidden: Array.from({ length: words.length }, (_, i) => i), auto: false, turn: state.turn },
			{ rng, now: 2000 }
		).ok,
		false
	);
	assert.equal(
		mod.act(state, hostOf(cA!), { type: 'censor', hidden: [words.length], auto: false, turn: state.turn }, { rng, now: 2000 })
			.ok,
		false
	);
	// close prematuro recusado.
	assert.equal(mod.act(state, hostOf('p1'), { type: 'close', turn: state.turn }, { rng, now: 5000 }).ok, false);
	// Turno atrasado recusado.
	assert.equal(
		mod.act(state, hostOf(cA!), { type: 'censor', hidden: [0], auto: false, turn: state.turn - 1 }, { rng, now: 2000 }).ok,
		false
	);

	// Envio após prazo + folga recusado.
	assert.equal(
		mod.act(
			state,
			hostOf(cA!),
			{ type: 'censor', hidden: [0], auto: true, turn: state.turn },
			{ rng, now: 1000 + 30000 + CLOSE_GRACE_MS + 1 }
		).ok,
		false
	);

	// Envios válidos para testar guessing.
	state = (
		mod.act(
			state,
			hostOf(cA!),
			{ type: 'censor', hidden: hideAllBut(words.length, 2), auto: false, turn: state.turn },
			{ rng, now: 3000 }
		) as { ok: true; state: TarjaPretaState }
	).state;
	// Envio duplicado do mesmo censor recusado.
	assert.equal(
		mod.act(state, hostOf(cA!), { type: 'censor', hidden: [0], auto: false, turn: state.turn }, { rng, now: 3500 }).ok,
		false
	);
	state = (
		mod.act(
			state,
			hostOf(cB!),
			{ type: 'censor', hidden: hideAllBut(words.length, 5), auto: false, turn: state.turn },
			{ rng, now: 4000 }
		) as { ok: true; state: TarjaPretaState }
	).state;

	// Censor não pode chutar nem dar giveUp.
	assert.equal(
		mod.act(state, hostOf(cA!), { type: 'guess', text: 'Chaves', stage: 0, turn: state.turn }, { rng, now: 5000 }).ok,
		false
	);
	assert.equal(
		mod.act(state, hostOf(cA!), { type: 'giveUp', stage: 0, turn: state.turn }, { rng, now: 5000 }).ok,
		false
	);
	// Palpite só com caracteres BiDi/controle é recusado como vazio.
	assert.equal(
		mod.act(state, hostOf(det), { type: 'guess', text: ' \u202E\u0000 ', stage: 0, turn: state.turn }, { rng, now: 5000 }).ok,
		false
	);
	// Stage errado recusado.
	assert.equal(
		mod.act(state, hostOf(det), { type: 'guess', text: 'Chaves', stage: 1, turn: state.turn }, { rng, now: 5000 }).ok,
		false
	);

	// Detetive dá giveUp na 1ª tentativa → vai para stage 1.
	state = (
		mod.act(state, hostOf(det), { type: 'giveUp', stage: 0, turn: state.turn }, { rng, now: 6000 }) as {
			ok: true;
			state: TarjaPretaState;
		}
	).state;
	assert.equal(state.stage, 1);

	// Ação atrasada de stage 0 não afeta stage 1.
	assert.equal(
		mod.act(state, hostOf(det), { type: 'giveUp', stage: 0, turn: state.turn }, { rng, now: 6500 }).ok,
		false
	);

	// giveUp na 2ª tentativa → revelação.
	state = (
		mod.act(state, hostOf(det), { type: 'giveUp', stage: 1, turn: state.turn }, { rng, now: 7000 }) as {
			ok: true;
			state: TarjaPretaState;
		}
	).state;
	assert.equal(state.phase, 'revealed');

	// Anfitrião NÃO pode aceitar um giveUp (guess === null).
	assert.equal(
		mod.act(state, hostOf('p1'), { type: 'judge', stage: 0, correct: true, turn: state.turn }, { rng, now: 8000 }).ok,
		false
	);
	// Não-anfitrião não pode avançar antes de HOST_AWAY_MS.
	const nonHost = PLAYERS.find((p) => p.id !== 'p1')!.id;
	assert.equal(
		mod.act(state, hostOf(nonHost), { type: 'next', turn: state.turn }, { rng, now: 7000 + HOST_AWAY_MS - 1 }).ok,
		false
	);
	// Após HOST_AWAY_MS, outro jogador ativo pode avançar.
	assert.equal(
		mod.act(state, hostOf(nonHost), { type: 'next', turn: state.turn }, { rng, now: 7000 + HOST_AWAY_MS }).ok,
		true
	);
});

test('sem envios no prazo fecha sem travar; saída do Detetive e saída abaixo de 3 jogadores', () => {
	const mod = createTarjaPretaModule(TEST_DATA);
	const rng = createSeededRng(123);

	// 1) Estouro sem nenhum envio → revelação com aborted = 'no-submissions'.
	let s1 = mod.start(PLAYERS_4, { laps: 1, seconds: 20 }, { rng, now: 1000, carry: undefined });
	const closed = mod.act(s1, hostOf('p1'), { type: 'close', turn: s1.turn }, { rng, now: 1000 + 20000 + CLOSE_GRACE_MS });
	assert.equal(closed.ok, true);
	s1 = closed.state;
	assert.equal(s1.phase, 'revealed');
	assert.equal(s1.aborted, 'no-submissions');

	// 2) Saída do Detetive com 4 jogadores (sobram 3 na fila) → cancela rodada com revealedAt=null (não burla HOST_AWAY_MS).
	const s2 = mod.start(PLAYERS_4, { laps: 1, seconds: 20 }, { rng, now: 1000, carry: undefined });
	let afterDetLeave = mod.leave(s2, s2.detectiveId);
	assert.equal(afterDetLeave.phase, 'revealed');
	assert.equal(afterDetLeave.aborted, 'detective-left');
	assert.equal(afterDetLeave.revealedAt, null);
	assert.deepEqual(afterDetLeave.cascade, []);
	assert.equal(afterDetLeave.totalRounds, 4); // rodada 1 cancelada + 3 detetives restantes na fila

	// Não-anfitrião NÃO consegue pular antes do carimbo + HOST_AWAY_MS mesmo 2 minutos depois de openedAt!
	const remainingNonHost = afterDetLeave.players.find((p) => !p.left && p.id !== 'p1')!.id;
	assert.equal(
		mod.act(afterDetLeave, { id: remainingNonHost, isHost: false }, { type: 'next', turn: afterDetLeave.turn }, { rng, now: 120000 })
			.ok,
		false
	);
	// close carimba revealedAt com a hora real do servidor; depois de HOST_AWAY_MS, não-anfitrião pode passar.
	const stamped = mod.act(
		afterDetLeave,
		{ id: remainingNonHost, isHost: false },
		{ type: 'close', turn: afterDetLeave.turn },
		{ rng, now: 120000 }
	);
	assert.equal(stamped.ok, true);
	afterDetLeave = stamped.state;
	assert.equal(afterDetLeave.revealedAt, 120000);
	assert.equal(
		mod.act(
			afterDetLeave,
			{ id: remainingNonHost, isHost: false },
			{ type: 'next', turn: afterDetLeave.turn },
			{ rng, now: 120000 + HOST_AWAY_MS - 1 }
		).ok,
		false
	);
	assert.equal(
		mod.act(
			afterDetLeave,
			{ id: remainingNonHost, isHost: false },
			{ type: 'next', turn: afterDetLeave.turn },
			{ rng, now: 120000 + HOST_AWAY_MS }
		).ok,
		true
	);

	// Saída de um censor com 4 jogadores reduz totalRounds para 3 (sai da fila futura).
	const [censorOut] = censorIds(s2);
	const afterCensorLeave = mod.leave(s2, censorOut!);
	assert.equal(afterCensorLeave.phase, 'censoring');
	assert.equal(afterCensorLeave.totalRounds, 3);

	// 3) Saída de qualquer jogador com apenas 3 ativos → partida termina.
	const s3 = mod.start(PLAYERS, { laps: 1, seconds: 20 }, { rng, now: 1000, carry: undefined });
	const ended = mod.leave(s3, 'p3');
	assert.equal(mod.isOver(ended), true);
});

test('skip troca o item mantendo rodada e Detetive; finish na revelação preserva pontos', () => {
	const mod = createTarjaPretaModule(TEST_DATA);
	const rng = createSeededRng(5);
	let s = mod.start(PLAYERS, { laps: 1, seconds: 30 }, { rng, now: 1000, carry: undefined });
	const firstItem = s.itemId;
	const firstDet = s.detectiveId;

	const skipped = mod.act(s, hostOf('p1'), { type: 'skip', turn: s.turn }, { rng, now: 2000 });
	assert.equal(skipped.ok, true);
	s = skipped.state;
	assert.notEqual(s.itemId, firstItem);
	assert.equal(s.detectiveId, firstDet);
	assert.equal(s.round, 1);

	// Completa rodada 1 e chama finish na revelação → pontos da rodada contam.
	const item = itemFor(s);
	const words = tokenizeClue(item.clue);
	const [cA, cB] = censorIds(s);
	s = (
		mod.act(
			s,
			hostOf(cA!),
			{ type: 'censor', hidden: hideAllBut(words.length, 2), auto: false, turn: s.turn },
			{ rng, now: 3000 }
		) as { ok: true; state: TarjaPretaState }
	).state;
	s = (
		mod.act(
			s,
			hostOf(cB!),
			{ type: 'censor', hidden: hideAllBut(words.length, 5), auto: false, turn: s.turn },
			{ rng, now: 3500 }
		) as { ok: true; state: TarjaPretaState }
	).state;
	s = (
		mod.act(
			s,
			hostOf(s.detectiveId),
			{ type: 'guess', text: item.answer, stage: 0, turn: s.turn },
			{ rng, now: 4000 }
		) as { ok: true; state: TarjaPretaState }
	).state;

	const finished = mod.finish(s);
	assert.equal(mod.isOver(finished), true);
	assert.equal(finished.players.find((p) => p.id === cA)?.score, 4);
	assert.equal(finished.players.find((p) => p.id === firstDet)?.score, 2);
});
