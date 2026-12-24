import assert from 'node:assert/strict';
import { test } from 'node:test';
import rawData from '#lib/games/diferentao/data.json' with { type: 'json' };
import { validatePrompts } from '#lib/games/vai-na-onda/rules.ts';

const data = validatePrompts('diferentao/data.json', rawData);

test('categorias: 8, cada uma com pelo menos 25 perguntas', () => {
	assert.equal(data.categories.length, 8);
	for (const c of data.categories) {
		const count = data.prompts.filter((p) => p.category === c.id).length;
		assert.ok(count >= 25, `${c.name}: ${count}`);
	}
});
