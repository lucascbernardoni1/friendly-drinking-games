import assert from 'node:assert/strict';
import { test } from 'node:test';
import data from '#lib/games/diferentao/data.json' with { type: 'json' };
import { groupAnswers } from '#lib/games/vai-na-onda/group.ts';
import { DIFERENTAO_PREVIEW, diferentaoPreviewScript } from '#lib/games/diferentao/preview.ts';
import { stateAt } from '#lib/utils/scene.ts';

test('diferentão: pergunta do data.json, duas respostas que se juntam e uma sozinha', () => {
	const { promptId, categoryName, prompt, answers } = DIFERENTAO_PREVIEW;
	const found = data.prompts.find((p) => p.id === promptId);
	assert.ok(found, 'pergunta da prévia existe no data.json');
	assert.equal(prompt, found.text);
	assert.equal(categoryName, data.categories.find((c) => c.id === found.category)?.name);
	const groups = groupAnswers(answers.map((a) => ({ id: a.name, text: a.text })));
	assert.deepEqual(Object.values(groups), ['g-Bia', 'g-Bia', 'g-Tati']);
});

test('diferentão: roteiro', () => {
	const at = (ms: number) => stateAt(diferentaoPreviewScript, ms);
	const scene = (answered: boolean, grouped: boolean, hidden: boolean) => ({ answered, grouped, hidden });
	assert.equal(diferentaoPreviewScript.cycle, 5200);
	assert.deepEqual(at(0), scene(false, false, true));
	assert.deepEqual(at(250), scene(false, false, false));
	assert.deepEqual(at(1000), scene(true, false, false));
	assert.deepEqual(at(2200), scene(true, true, false));
	assert.deepEqual(at(4800), scene(true, true, true));
	assert.deepEqual(diferentaoPreviewScript.final, scene(true, true, false));
});
