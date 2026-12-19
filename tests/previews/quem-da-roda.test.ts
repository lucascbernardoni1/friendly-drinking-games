import assert from 'node:assert/strict';
import { test } from 'node:test';
import quemDaRodaData from '#lib/games/quem-da-roda/data.json' with { type: 'json' };
import { QUEM_DA_RODA_PREVIEW, quemDaRodaPreviewScript } from '#lib/games/quem-da-roda/preview.ts';
import { buildRoundResult } from '#lib/games/quem-da-roda/rules.ts';
import { stateAt } from '#lib/utils/scene.ts';

test('quem da roda: pergunta bate com data.json e perdedor bate com as regras', () => {
	const item = quemDaRodaData.prompts.find((p) => p.id === QUEM_DA_RODA_PREVIEW.promptId);
	assert.ok(item, 'pergunta da prévia existe no data.json');
	assert.equal(QUEM_DA_RODA_PREVIEW.prompt, item.text);

	const players = QUEM_DA_RODA_PREVIEW.players.map((name) => ({ id: name, name, lives: 3, left: false }));
	const result = buildRoundResult(players, QUEM_DA_RODA_PREVIEW.votes);
	assert.deepEqual(result.majorityTargetIds, ['Caio']);
	assert.deepEqual(result.losers, [QUEM_DA_RODA_PREVIEW.loser]);
});

test('quem da roda: roteiro', () => {
	const at = (ms: number) => stateAt(quemDaRodaPreviewScript, ms);
	const scene = (tallies: boolean, verdict: boolean, hidden: boolean) => ({ tallies, verdict, hidden });
	assert.equal(quemDaRodaPreviewScript.cycle, 5200);
	assert.deepEqual(at(0), scene(false, false, true));
	assert.deepEqual(at(250), scene(false, false, false));
	assert.deepEqual(at(950), scene(true, false, false));
	assert.deepEqual(at(1900), scene(true, true, false));
	assert.deepEqual(at(4800), scene(true, true, true));
	assert.deepEqual(quemDaRodaPreviewScript.final, scene(true, true, false));
});
