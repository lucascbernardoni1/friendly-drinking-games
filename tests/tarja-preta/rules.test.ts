import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	buildCascadeQueue,
	buildDossierTokens,
	normalizeHidden,
	rankSubmissions,
	riskBonus,
	roundPoints,
	tokenizeClue
} from '#lib/games/tarja-preta/rules.ts';
import type { TarjaAttempt, TarjaSubmission } from '#lib/games/tarja-preta/types.ts';

test('tokenizeClue quebra consistentemente por espaços', () => {
	assert.deepEqual(tokenizeClue('  Um  dois\ttrês  '), ['Um', 'dois', 'três']);
});

test('normalizeHidden valida limites, inteiros, unicidade e ordenação', () => {
	assert.deepEqual(normalizeHidden([4, 1, 2], 6), [1, 2, 4]);
	// Rejeita 0 tarjas ou todas tarjadas.
	assert.equal(normalizeHidden([], 6), null);
	assert.equal(normalizeHidden([0, 1, 2, 3, 4, 5], 6), null);
	// Rejeita duplicados, negativos, fora do limite, floats, NaN e Infinity.
	assert.equal(normalizeHidden([1, 1], 6), null);
	assert.equal(normalizeHidden([-1], 6), null);
	assert.equal(normalizeHidden([6], 6), null);
	assert.equal(normalizeHidden([1.5], 6), null);
	assert.equal(normalizeHidden([Number.NaN], 6), null);
	assert.equal(normalizeHidden([Number.POSITIVE_INFINITY], 6), null);
});

test('rankSubmissions e buildCascadeQueue respeitam ousadia, envio manual, ordem e deduplicação', () => {
	const subs: TarjaSubmission[] = [
		{ id: 'c1', hidden: [0, 1, 2], visibleCount: 3, auto: true },
		{ id: 'c2', hidden: [0, 1, 2, 3], visibleCount: 2, auto: false },
		{ id: 'c3', hidden: [0, 1, 2, 3], visibleCount: 2, auto: false }, // mesmo conjunto de tarjas que c2
		{ id: 'c4', hidden: [0, 1, 2], visibleCount: 3, auto: false } // manual vence auto c1 no desempate
	];

	const ranked = rankSubmissions(subs);
	assert.deepEqual(
		ranked.map((s) => s.id),
		['c2', 'c3', 'c4', 'c1']
	);

	// Cascata pula c3 (tarjas idênticas a c2) e escolhe c4 como 2ª chance.
	const cascade = buildCascadeQueue(subs);
	assert.deepEqual(
		cascade.map((s) => s.id),
		['c2', 'c4']
	);

	// Se todos enviarem exatamente as mesmas tarjas, a cascata tem só 1 entrada.
	const identical = buildCascadeQueue([subs[1]!, subs[2]!]);
	assert.deepEqual(
		identical.map((s) => s.id),
		['c2']
	);
});

test('buildDossierTokens oculta texto real quando exposeHidden é falso', () => {
	const words = ['Garoto', 'mora', 'num', 'barril'];
	const hidden = [0, 1, 2];

	const secretView = buildDossierTokens(words, hidden, false);
	assert.deepEqual(
		secretView.map((t) => [t.text, t.redacted]),
		[
			[null, true],
			[null, true],
			[null, true],
			['barril', false]
		]
	);

	const fullView = buildDossierTokens(words, hidden, true);
	assert.deepEqual(
		fullView.map((t) => [t.text, t.redacted]),
		[
			['Garoto', true],
			['mora', true],
			['num', true],
			['barril', false]
		]
	);
});

test('riskBonus e roundPoints cobrem 1ª tentativa, 2ª chance, erro duplo e revisão do anfitrião', () => {
	assert.equal(riskBonus(1), 2);
	assert.equal(riskBonus(2), 2);
	assert.equal(riskBonus(3), 1);
	assert.equal(riskBonus(4), 1);
	assert.equal(riskBonus(5), 0);

	// Acerto de primeira com 2 palavras visíveis: Detetive +2, Censor +4.
	const hit1: TarjaAttempt[] = [
		{ stage: 0, censorId: 'c1', hidden: [0, 1, 2, 3], visibleCount: 2, guess: 'Chaves', matched: true, correct: true }
	];
	const r1 = roundPoints(hit1, 'det');
	assert.deepEqual(r1.deltas, { det: 2, c1: 4 });
	assert.deepEqual(r1.outcomes, [{ censorDelta: 4, detectiveDelta: 2, superseded: false }]);

	// Erro na 1ª (-1 pro c1) e acerto na 2ª com 4 palavras (+1 det, +2 c2).
	const hit2: TarjaAttempt[] = [
		{ stage: 0, censorId: 'c1', hidden: [0, 1, 2, 3, 4], visibleCount: 1, guess: 'Kiko', matched: false, correct: false },
		{ stage: 1, censorId: 'c2', hidden: [0, 1], visibleCount: 4, guess: 'Chaves', matched: true, correct: true }
	];
	const r2 = roundPoints(hit2, 'det');
	assert.deepEqual(r2.deltas, { c1: -1, det: 1, c2: 2 });
	assert.deepEqual(r2.outcomes, [
		{ censorDelta: -1, detectiveDelta: 0, superseded: false },
		{ censorDelta: 2, detectiveDelta: 1, superseded: false }
	]);

	// Anfitrião aceita retroativamente a 1ª tentativa: 1ª vence e 2ª fica anulada (0 pontos pra c2).
	const override1: TarjaAttempt[] = [
		{ ...hit2[0]!, correct: true },
		hit2[1]!
	];
	const rOverride = roundPoints(override1, 'det');
	assert.deepEqual(rOverride.deltas, { det: 2, c1: 4 });
	assert.deepEqual(rOverride.outcomes, [
		{ censorDelta: 4, detectiveDelta: 2, superseded: false },
		{ censorDelta: 0, detectiveDelta: 0, superseded: true }
	]);

	// Ambos erram: ambos os censores levam -1, Detetive leva 0.
	const bothFail: TarjaAttempt[] = [
		hit2[0]!,
		{ ...hit2[1]!, guess: null, matched: false, correct: false }
	];
	const rFail = roundPoints(bothFail, 'det');
	assert.deepEqual(rFail.deltas, { c1: -1, c2: -1 });
});
