import type { GameId } from '#lib/games/index.ts';
import type { SurfaceColor } from '#lib/types.ts';

/** Tipos de novidade, com a etiqueta da página. */
export const NEWS_TYPES = {
	jogo: { label: 'Jogo novo', color: 'pink' },
	novidade: { label: 'Novidade', color: 'yellow' },
	conteudo: { label: 'Conteúdo', color: 'lilac' },
	correcao: { label: 'Correção', color: 'cyan' }
} as const satisfies Record<string, { label: string; color: SurfaceColor }>;

export type NewsType = keyof typeof NEWS_TYPES;

/** Formato do data.json. `type` e `game` chegam como texto solto: a validação confere os dois. */
export interface NewsData {
	days: {
		/** AAAA-MM-DD, da mais nova para a mais antiga. */
		date: string;
		items: { type: string; game?: string; text: string }[];
	}[];
}

export interface NewsItem {
	type: NewsType;
	/** Jogo de que a novidade fala; sem ele, vale para o site todo. */
	game?: GameId;
	text: string;
}

export interface NewsDay {
	date: string;
	items: NewsItem[];
}
