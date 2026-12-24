// Temas visuais das categorias, compartilhados pelos jogos: cada categoria do data.json aponta para um.
// Puro (sem Svelte nem JSON): o servidor também importa. O desenho de cada tema fica em fundos.ts.

export const CATEGORY_THEMES = [
	'animais',
	'arte',
	'bizarro',
	'brasil',
	'casa',
	'ciencia',
	'cinema',
	'comida',
	'contas',
	'corpo',
	'cotidiano',
	'cultura',
	'espaco',
	'esporte',
	'famosos',
	'futebol',
	'historia',
	'ideias',
	'infancia',
	'letras',
	'mapa',
	'memes',
	'musica',
	'personagens',
	'pessoas',
	'propaganda',
	'role',
	'tv'
] as const;

export type CategoryTheme = (typeof CATEGORY_THEMES)[number];

function isCategoryTheme(value: string): value is CategoryTheme {
	return (CATEGORY_THEMES as readonly string[]).includes(value);
}

/**
 * Confere o tema de uma categoria do data.json (erro em build). `used` junta os temas já vistos no jogo:
 * duas categorias do mesmo jogo não podem ter a mesma cara.
 */
export function parseCategoryTheme(value: string, where: string, used: Set<CategoryTheme>): CategoryTheme {
	if (!isCategoryTheme(value)) throw new Error(`${where} tem tema desconhecido "${value}".`);
	if (used.has(value)) throw new Error(`${where} repete o tema "${value}".`);
	used.add(value);
	return value;
}
