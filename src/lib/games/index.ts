import type { Path } from '$app/types';
import type { AccentColor } from '#lib/types.ts';

/** Metadados de um jogo, usados pela home e pela própria página do jogo. */
export interface GameInfo {
	/** Identificador único; por convenção igual ao nome da pasta em src/lib/games. */
	id: string;
	name: string;
	/** Uma frase curta exibida no card da home. */
	description: string;
	emoji: string;
	/** Cor do jogo: fundo do card na home, do título no cabeçalho e da tela de passar o celular. */
	color: AccentColor;
	minPlayers: number;
	maxPlayers: number;
	/** Caminho da rota, relativo à raiz e com barra final (ex.: 'quiz/'). Tipado pelas rotas existentes. */
	route: Path;
}

/** Registro central de jogos. A home lista exatamente esta ordem. */
export const games = [
	{
		id: 'quiz',
		name: 'Quiz',
		description: 'Perguntas de conhecimentos gerais. Vale tudo, menos jogar no Google.',
		emoji: '🧠',
		color: 'pink',
		minPlayers: 2,
		maxPlayers: 8,
		route: 'quiz/'
	},
	{
		id: 'se-passou',
		name: 'Se passou',
		description: 'Cada um chuta mais alto que o anterior. Passou da conta, perdeu vida.',
		emoji: '📈',
		color: 'blue',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'se-passou/'
	},
	{
		id: 'impostor',
		name: 'Impostor',
		description: 'Todo mundo tem a mesma palavra. Menos um, que nem sabe disso.',
		emoji: '🕵️',
		color: 'yellow',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'impostor/'
	}
] as const satisfies readonly GameInfo[];

export type GameId = (typeof games)[number]['id'];

export function getGame(id: GameId): GameInfo {
	const game = games.find((g) => g.id === id);
	if (!game) throw new Error(`Jogo não registrado: ${id}`);
	return game;
}

/** Faixa de jogadores para chips: "2–8 pessoas" (ou "4 pessoas" se fixo). */
export function formatPlayerRange(game: Pick<GameInfo, 'minPlayers' | 'maxPlayers'>): string {
	return game.minPlayers === game.maxPlayers
		? `${game.minPlayers} pessoas`
		: `${game.minPlayers}–${game.maxPlayers} pessoas`;
}
