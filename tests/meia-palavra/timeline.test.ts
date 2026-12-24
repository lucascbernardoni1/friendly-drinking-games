import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	answerDuty,
	canPass,
	CLOSE_GRACE_MS,
	HOST_AWAY_MS,
	NOTHING_SENT,
	recordSent,
	remainingMs
} from '#lib/games/meia-palavra/timeline.ts';
import type { MeiaPalavraView } from '#lib/games/meia-palavra/types.ts';

const player = (id: string, sent = false, left = false) => ({ id, name: id, score: 0, left, sent });

function view(patch: Partial<MeiaPalavraView> = {}): MeiaPalavraView {
	return {
		phase: 'writing',
		round: 1,
		totalRounds: 5,
		turn: 1,
		startedAt: 1000,
		openedAt: 1000,
		answerMs: 30000,
		revealedAt: null,
		phrase: { start: 'Começo', categoryName: 'Ditado', categoryTheme: 'letras', answer: null, source: null },
		restarted: false,
		players: [player('a'), player('b')],
		me: 'a',
		myAnswer: null,
		entries: null,
		...patch
	};
}
const DEADLINE = 31000;

test('remainingMs: desce da abertura ao prazo e não fica negativo', () => {
	assert.equal(remainingMs(view(), 1000), 30000);
	assert.equal(remainingMs(view(), 500), 30000);
	assert.equal(remainingMs(view(), 21000), 10000);
	assert.equal(remainingMs(view(), 99999), 0);
});

test('answerDuty: no prazo manda o rascunho, uma vez por frase', () => {
	const v = view();
	assert.equal(answerDuty(v, DEADLINE - 1, true, NOTHING_SENT), null);
	assert.deepEqual(answerDuty(v, DEADLINE, true, NOTHING_SENT), { type: 'answer' });
	const sent = recordSent(v, DEADLINE, NOTHING_SENT, { type: 'answer' });
	assert.equal(answerDuty(v, DEADLINE + 10, true, sent), null);
});

test('answerDuty: sem rascunho, ou já enviado, não manda resposta', () => {
	assert.equal(answerDuty(view(), DEADLINE, false, NOTHING_SENT), null);
	const sentAlready = view({ players: [player('a', true), player('b')] });
	assert.equal(answerDuty(sentAlready, DEADLINE, true, NOTHING_SENT), null);
});

test('answerDuty: avisa para fechar depois da folga, no máximo a cada 2s', () => {
	const v = view();
	const due = DEADLINE + CLOSE_GRACE_MS + 300;
	assert.equal(answerDuty(v, due - 1, false, NOTHING_SENT), null);
	assert.deepEqual(answerDuty(v, due, false, NOTHING_SENT), { type: 'close' });
	const sent = recordSent(v, due, NOTHING_SENT, { type: 'close' });
	assert.equal(answerDuty(v, due + 1999, false, sent), null);
	assert.deepEqual(answerDuty(v, due + 2000, false, sent), { type: 'close' });
});

test('answerDuty: todos os que restam enviaram (alguém saiu) → fecha na hora', () => {
	const v = view({ players: [player('a', true), player('b', false, true), player('c', true)] });
	assert.deepEqual(answerDuty(v, 5000, false, NOTHING_SENT), { type: 'close' });
});

test('answerDuty: quem não joga, ou fora da escrita, não manda nada', () => {
	assert.equal(answerDuty(view({ me: null }), 99999, true, NOTHING_SENT), null);
	assert.equal(answerDuty(view({ me: 'z' }), 99999, true, NOTHING_SENT), null);
	const left = view({ players: [player('a', false, true), player('b')] });
	assert.equal(answerDuty(left, 99999, true, NOTHING_SENT), null);
	assert.equal(answerDuty(view({ phase: 'revealed', revealedAt: 2000 }), 99999, true, NOTHING_SENT), null);
});

test('recordSent: partida nova repete os números das frases e começa do zero', () => {
	const sent = recordSent(view(), DEADLINE, NOTHING_SENT, { type: 'answer' });
	const again = view({ startedAt: 50000, openedAt: 50000 });
	assert.deepEqual(answerDuty(again, 80000, true, sent), { type: 'answer' });
	const nextPhrase = view({ turn: 2, openedAt: 50000 });
	assert.deepEqual(answerDuty(nextPhrase, 80000, true, sent), { type: 'answer' });
});

test('canPass: anfitrião sempre; outro jogador só com ele fora e depois da espera', () => {
	const v = view({ phase: 'revealed', revealedAt: 2000 });
	const orphan = { isHost: false, hostConnected: false };
	assert.equal(canPass(v, 2000, { isHost: true, hostConnected: true }), true);
	assert.equal(canPass(v, 999999, { isHost: false, hostConnected: true }), false);
	assert.equal(canPass(v, 2000 + HOST_AWAY_MS + 299, orphan), false);
	assert.equal(canPass(v, 2000 + HOST_AWAY_MS + 300, orphan), true);
	assert.equal(canPass({ ...v, me: null }, 999999, orphan), false);
	assert.equal(canPass(view(), 999999, { isHost: true, hostConnected: true }), false);
});
