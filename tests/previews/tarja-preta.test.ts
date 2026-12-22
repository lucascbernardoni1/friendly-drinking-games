import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '#lib/games/tarja-preta/data.json' with { type: 'json' };
import { matchesTarjaAnswer } from '#lib/games/tarja-preta/match.ts';
import { TARJA_PRETA_PREVIEW, tarjaPretaPreviewScript } from '#lib/games/tarja-preta/preview.ts';
import { tokenizeClue } from '#lib/games/tarja-preta/rules.ts';
import { stateAt } from '#lib/utils/scene.ts';

test('tarja preta: conteúdo da prévia vem do data.json e resposta é aceita', () => {
	const { itemId, answer, words } = TARJA_PRETA_PREVIEW;
	const item = data.items.find((i) => i.id === itemId);
	assert.ok(item, 'item da prévia existe no data.json');
	assert.equal(answer, item.answer);
	assert.equal(matchesTarjaAnswer(answer, item), true);

	const clueTokens = tokenizeClue(item.clue).map((w) => w.replace(/[.,!?]+$/, '').toLowerCase());
	for (const word of words) {
		assert.ok(
			clueTokens.includes(word.text.toLowerCase()),
			`palavra "${word.text}" da prévia existe na pista do data.json`
		);
	}
	assert.equal(words.filter((w) => !w.redacted).length, 2);
});

test('tarja preta: roteiro da prévia', () => {
	const at = (ms: number) => stateAt(tarjaPretaPreviewScript, ms);
	const scene = (redactedStep: 0 | 1 | 2, solved: boolean, hidden: boolean) => ({
		redactedStep,
		solved,
		hidden
	});
	assert.equal(tarjaPretaPreviewScript.cycle, 5400);
	assert.deepEqual(at(0), scene(0, false, true));
	assert.deepEqual(at(250), scene(0, false, false));
	assert.deepEqual(at(1000), scene(1, false, false));
	assert.deepEqual(at(1800), scene(2, false, false));
	assert.deepEqual(at(2700), scene(2, true, false));
	assert.deepEqual(at(5000), scene(2, true, true));
	assert.deepEqual(tarjaPretaPreviewScript.final, scene(2, true, false));
});
