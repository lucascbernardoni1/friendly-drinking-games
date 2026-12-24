import type { Path } from '$app/types';
import type { AccentColor } from '#lib/types.ts';
import caoIcon from './cao/icon.webp';
import chutometroIcon from './chutometro/icon.webp';
import diferentaoIcon from './diferentao/icon.webp';
import impostorIcon from './impostor/icon.webp';
import meiaPalavraIcon from './meia-palavra/icon.webp';
import paletaIcon from './paleta/icon.webp';
import quemDaRodaIcon from './quem-da-roda/icon.webp';
import quizIcon from './quiz/icon.webp';
import relampagoIcon from './relampago/icon.webp';
import sePassouIcon from './se-passou/icon.webp';
import sintoniaIcon from './sintonia/icon.webp';
import tarjaPretaIcon from './tarja-preta/icon.webp';
import vaiNaOndaIcon from './vai-na-onda/icon.webp';

/** Metadados de um jogo, usados pela home e pela própria página do jogo. */
export interface GameInfo {
	/** Identificador único; por convenção igual ao nome da pasta em src/lib/games. */
	id: string;
	name: string;
	/** Uma frase curta exibida no card da home. */
	description: string;
	/** Ícone do jogo: imagem importada de `<id>/icon.webp` (128×128, fundo transparente). */
	icon: string;
	/** Cor do jogo: fundo do card na home, do título no cabeçalho e da tela de passar o celular. */
	color: AccentColor;
	minPlayers: number;
	/** `Infinity` = sem limite (ex.: cada um joga no próprio celular). */
	maxPlayers: number;
	/** Caminho da rota, relativo à raiz e com barra final (ex.: 'quiz/'). Tipado pelas rotas existentes. */
	route: Path;
	/** Em manutenção: na home o card aparece desabilitado, sem "Jogar", com a etiqueta "Em manutenção". */
	maintenance?: boolean;
	/** Jogo recém-chegado: na home ganha a etiqueta brilhante "Novo". */
	isNew?: boolean;
}

/** Registro central de jogos. A home lista exatamente esta ordem. */
export const games = [
	{
		id: 'diferentao',
		name: 'Diferentão',
		description: 'Escreva o que ninguém mais vai escrever. Repetiu, não pontua.',
		icon: diferentaoIcon,
		color: 'pink',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'diferentao/',
		isNew: true
	},
	{
		id: 'tarja-preta',
		name: 'Tarja preta',
		description: 'Censure a pista com tarjas pretas. Quem deixar menos palavras manda pro Detetive.',
		icon: tarjaPretaIcon,
		color: 'blue',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'tarja-preta/',
		isNew: true
	},
	{
		id: 'vai-na-onda',
		name: 'Vai na onda',
		description: 'Escreva o que a galera vai escrever. Pensou igual, pontua.',
		icon: vaiNaOndaIcon,
		color: 'blue',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'vai-na-onda/',
		isNew: true
	},
	{
		id: 'relampago',
		name: 'Relâmpago',
		description: 'Provas de reflexo de poucos segundos. O mais lento perde um copinho.',
		icon: relampagoIcon,
		color: 'yellow',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'relampago/',
		isNew: true
	},
	{
		id: 'se-passou',
		name: 'Se passou',
		description: 'Cada um chuta mais alto que o anterior. Passou da conta, perdeu vida.',
		icon: sePassouIcon,
		color: 'blue',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'se-passou/'
	},
	{
		id: 'impostor',
		name: 'Impostor',
		description: 'Todo mundo tem a mesma palavra. Menos um: o impostor.',
		icon: impostorIcon,
		color: 'yellow',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'impostor/'
	},
	{
		id: 'paleta',
		name: 'Paleta',
		description: 'Refaça a cor de acordo com a categoria.',
		icon: paletaIcon,
		color: 'teal',
		minPlayers: 1,
		maxPlayers: 12,
		route: 'paleta/'
	},
	{
		id: 'chutometro',
		name: 'Chutômetro',
		description: 'Todo mundo chuta um número. Quem ficar mais longe perde vida.',
		icon: chutometroIcon,
		color: 'pink',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'chutometro/'
	},
	{
		id: 'sintonia',
		name: 'Sintonia',
		description: 'Um dá a dica num espectro, o resto tenta acertar o ponto.',
		icon: sintoniaIcon,
		color: 'blue',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'sintonia/'
	},
	{
		id: 'cao',
		name: 'Caô',
		description: 'Invente uma mentira convincente e tente descobrir qual opção é verdade.',
		icon: caoIcon,
		color: 'yellow',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'cao/'
	},
	{
		id: 'meia-palavra',
		name: 'Meia palavra',
		description: 'A frase começa, você termina. Ditado, filme, meme e mais.',
		icon: meiaPalavraIcon,
		color: 'teal',
		minPlayers: 2,
		maxPlayers: 12,
		route: 'meia-palavra/'
	},
	{
		id: 'quem-da-roda',
		name: 'Quem da roda?',
		description: 'Todo mundo aponta alguém em segredo. Quem votar fora da maioria perde vida.',
		icon: quemDaRodaIcon,
		color: 'yellow',
		minPlayers: 3,
		maxPlayers: 12,
		route: 'quem-da-roda/'
	},
	{
		id: 'quiz',
		name: 'Quiz',
		description: 'Perguntas de conhecimentos gerais. Vale tudo, menos jogar no Google.',
		icon: quizIcon,
		color: 'pink',
		minPlayers: 2,
		maxPlayers: 8,
		route: 'quiz/'
	}
] as const satisfies readonly GameInfo[];

export type GameId = (typeof games)[number]['id'];

/** Jogo que dá para jogar agora (fora de manutenção). */
export function isAvailable(game: GameInfo): boolean {
	return game.maintenance !== true;
}

export function getGame(id: GameId): GameInfo {
	const game = games.find((g) => g.id === id);
	if (!game) throw new Error(`Jogo não registrado: ${id}`);
	return game;
}

/** Faixa de jogadores para chips: "2–8 pessoas" (ou "4 pessoas" se fixo, "1+ pessoas" sem limite). */
export function formatPlayerRange(game: Pick<GameInfo, 'minPlayers' | 'maxPlayers'>): string {
	if (game.maxPlayers === Infinity) {
		return `${game.minPlayers}+ pessoas`;
	}
	return game.minPlayers === game.maxPlayers
		? `${game.minPlayers} pessoas`
		: `${game.minPlayers}–${game.maxPlayers} pessoas`;
}
