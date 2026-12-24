import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BACKGROUNDS, backgroundSvg } from '#lib/categorias/fundos.ts';
import { CATEGORY_THEMES, parseCategoryTheme, type CategoryTheme } from '#lib/categorias/temas.ts';

const GAMES = ['cao', 'diferentao', 'meia-palavra', 'se-passou', 'sintonia', 'tarja-preta', 'vai-na-onda'];

test('todo tema tem cor que existe em app.css e algum desenho', () => {
	const css = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8');
	for (const theme of CATEGORY_THEMES) {
		const { color, base, scatter } = BACKGROUNDS[theme];
		assert.ok(css.includes(`--${color}:`), `${theme}: --${color} não existe`);
		assert.ok(base || scatter, `${theme} sem desenho`);
	}
});

test('o fundo sai igual toda vez', () => {
	assert.equal(backgroundSvg('espaco'), backgroundSvg('espaco'));
});

test('categorias do mesmo jogo têm temas válidos e cores diferentes', () => {
	for (const game of GAMES) {
		const url = new URL(`../../src/lib/games/${game}/data.json`, import.meta.url);
		const { categories } = JSON.parse(readFileSync(url, 'utf8')) as { categories: { id: string; theme: string }[] };
		const used = new Set<CategoryTheme>();
		const colors = categories.map((c) => BACKGROUNDS[parseCategoryTheme(c.theme, `${game}/${c.id}`, used)].color);
		assert.equal(new Set(colors).size, colors.length, `${game}: cor repetida em ${colors.join(', ')}`);
	}
});

test('tema desconhecido ou repetido é erro', () => {
	assert.throws(() => parseCategoryTheme('neon', 'x', new Set()), /desconhecido/);
	assert.throws(() => parseCategoryTheme('mapa', 'x', new Set<CategoryTheme>(['mapa'])), /repete/);
});
