import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	canPass,
	censorDuty,
	CLOSE_GRACE_MS,
	HOST_AWAY_MS,
	NOTHING_SENT,
	recordSent,
	remainingMs
} from '#lib/games/tarja-preta/timeline.ts';
import type { TarjaPretaView } from '#lib/games/tarja-preta/types.ts';

function sampleView(overrides: Partial<TarjaPretaView> = {}): TarjaPretaView {
	return {
		phase: 'censoring',
		round: 1,
		totalRounds: 3,
		turn: 1,
		startedAt: 1000,
		openedAt: 1000,
		censorMs: 30000,
		revealedAt: null,
		detectiveId: 'p1',
		detectiveName: 'Ana',
		categoryName: 'Personagens',
		categoryTheme: 'personagens',
		restarted: false,
		players: [
			{ id: 'p1', name: 'Ana', score: 0, left: false, isDetective: true, sent: false },
			{ id: 'p2', name: 'Beto', score: 0, left: false, isDetective: false, sent: false },
			{ id: 'p3', name: 'Carla', score: 0, left: false, isDetective: false, sent: false }
		],
		me: 'p2',
		isDetective: false,
		answer: 'Chaves',
		note: null,
		clueWords: ['Garoto', 'mora', 'num', 'barril'],
		myHidden: null,
		activeDossier: null,
		attempts: [],
		roundDeltas: null,
		gallery: null,
		aborted: null,
		...overrides
	};
}

test('remainingMs limita entre 0 e censorMs', () => {
	const v = sampleView();
	assert.equal(remainingMs(v, 500), 30000);
	assert.equal(remainingMs(v, 11000), 20000);
	assert.equal(remainingMs(v, 40000), 0);
});

test('censorDuty envia rascunho válido no prazo e agenda close com folga e throttling', () => {
	const v = sampleView();
	// Antes do prazo, sem ação.
	assert.equal(censorDuty(v, 30999, true, NOTHING_SENT), null);
	// No prazo, com rascunho válido → envia censor automático.
	assert.deepEqual(censorDuty(v, 31000, true, NOTHING_SENT), { type: 'censor' });
	// Sem rascunho válido → não envia censor automático.
	assert.equal(censorDuty(v, 31000, false, NOTHING_SENT), null);
	// Detetive nunca envia censor automático.
	assert.equal(censorDuty(sampleView({ me: 'p1', isDetective: true }), 31000, true, NOTHING_SENT), null);

	// Depois de enviar o rascunho, espera a folga + margem antes de mandar close.
	const afterCensor = recordSent(v, 31000, NOTHING_SENT, { type: 'censor' });
	assert.equal(censorDuty(v, 31000 + CLOSE_GRACE_MS, true, afterCensor), null);
	const closeDue = 31000 + CLOSE_GRACE_MS + 300;
	assert.deepEqual(censorDuty(v, closeDue, true, afterCensor), { type: 'close' });

	// Throttling de 2s entre dois close.
	const afterClose = recordSent(v, closeDue, afterCensor, { type: 'close' });
	assert.equal(censorDuty(v, closeDue + 1999, true, afterClose), null);
	assert.deepEqual(censorDuty(v, closeDue + 2000, true, afterClose), { type: 'close' });
});

test('censorDuty manda close imediato quando todos os censores restantes já travaram', () => {
	const v = sampleView({
		players: [
			{ id: 'p1', name: 'Ana', score: 0, left: false, isDetective: true, sent: false },
			{ id: 'p2', name: 'Beto', score: 0, left: false, isDetective: false, sent: true },
			{ id: 'p3', name: 'Carla', score: 0, left: true, isDetective: false, sent: false }
		]
	});
	assert.deepEqual(censorDuty(v, 5000, false, NOTHING_SENT), { type: 'close' });
});

test('canPass libera anfitrião na hora e outro jogador após 30s com anfitrião fora', () => {
	const v = sampleView({ phase: 'revealed', revealedAt: 50000 });
	assert.equal(canPass(v, 50000, { isHost: true, hostConnected: true }), true);
	assert.equal(canPass(v, 50000 + HOST_AWAY_MS + 500, { isHost: false, hostConnected: true }), false);
	assert.equal(canPass(v, 50000 + HOST_AWAY_MS, { isHost: false, hostConnected: false }), false);
	assert.equal(canPass(v, 50000 + HOST_AWAY_MS + 300, { isHost: false, hostConnected: false }), true);

	// Quando revealedAt é null (detective-left antes do carimbo): anfitrião pode passar, não-anfitrião não;
	// censorDuty agenda `close` para carimbar o relógio real do servidor.
	const unstamped = sampleView({ phase: 'revealed', revealedAt: null });
	assert.equal(canPass(unstamped, 999999, { isHost: true, hostConnected: true }), true);
	assert.equal(canPass(unstamped, 999999, { isHost: false, hostConnected: false }), false);
	assert.deepEqual(censorDuty(unstamped, 50000, false, NOTHING_SENT), { type: 'close' });
});
