import { games, type GameId } from '#lib/games/index.ts';
import rawData from './data.json';
import { NEWS_TYPES, type NewsData, type NewsDay, type NewsType } from './types.ts';

function isNewsType(value: string): value is NewsType {
	return Object.hasOwn(NEWS_TYPES, value);
}

function isGameId(value: string): value is GameId {
	return games.some((game) => game.id === value);
}

function isIsoDate(value: string): boolean {
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Confere o data.json em tempo de build: tipo, jogo, data e ordem errados quebram o build. */
export function validateNews(data: NewsData): NewsDay[] {
	if (data.days.length === 0) throw new Error('novidades/data.json: lista vazia.');
	return data.days.map(({ date, items }, i) => {
		const where = `novidades/data.json: dia "${date}"`;
		if (!isIsoDate(date)) throw new Error(`${where} não é uma data AAAA-MM-DD.`);
		const newer = data.days[i - 1];
		if (newer && newer.date <= date) {
			throw new Error(`${where} fora de ordem ou repetido (o mais novo vem primeiro).`);
		}
		if (items.length === 0) throw new Error(`${where} sem itens.`);
		return {
			date,
			items: items.map(({ type, game, text }) => {
				if (!isNewsType(type)) throw new Error(`${where} tem tipo desconhecido: "${type}".`);
				if (text.trim() === '') throw new Error(`${where} tem item sem texto.`);
				if (game === undefined) return { type, text };
				if (!isGameId(game)) throw new Error(`${where} tem jogo desconhecido: "${game}".`);
				return { type, game, text };
			})
		};
	});
}

export const news = validateNews(rawData);

/** Data da novidade mais recente (AAAA-MM-DD). */
export const latestNewsDate = news[0]?.date ?? '';
