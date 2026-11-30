/** Linha do placar final, usada por qualquer jogo. */
export interface ScoreEntry {
	name: string;
	score: number;
}

/** Linha do placar já ordenada, com posição (empates dividem a mesma posição). */
export interface RankedEntry extends ScoreEntry {
	rank: number;
}

/** Cores de destaque do tema. Cada uma é um token de mesmo nome em app.css (`--pink`, ...). */
export type AccentColor = 'pink' | 'yellow' | 'blue' | 'teal' | 'orange';

/** Fundo de Card/Chip: uma cor de destaque ou branco. */
export type SurfaceColor = AccentColor | 'white';

/** Cores do Button. Laranja fica de fora: no tema ele significa erro. */
export type ButtonVariant = 'pink' | 'yellow' | 'blue' | 'teal' | 'white';
