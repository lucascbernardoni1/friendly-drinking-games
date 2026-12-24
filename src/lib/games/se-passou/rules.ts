// Regras puras do Se passou, comuns ao modo local e à sala. Sem JSON nem Svelte: roda no Node (testes),
// no servidor e no site.
import type { ScoreEntry } from '#lib/types.ts';
import { formatNumber } from '#lib/utils/format.ts';
import type { SePassouQuestion, SePassouSalaPlayer } from './types.ts';

/** Vidas de cada jogador no começo da partida. */
export const STARTING_LIVES = 3;

/** Resposta pronta para exibir: "72 km/h", "384.400 km", "13,29 km", "1888". */
export function formatAnswer(q: Pick<SePassouQuestion, 'answer' | 'unit'>): string {
	const value = formatNumber(q.answer);
	return q.unit ? `${value} ${q.unit}` : value;
}

/** Linhas do placar final da sala: vivos na frente (mais vidas, melhor), depois quem saiu mais tarde. */
export function scoreEntries(players: readonly SePassouSalaPlayer[]): ScoreEntry[] {
	return players.map((p) => ({
		name: p.name,
		score: p.eliminatedRound === null ? 1000 + p.lives : p.eliminatedRound
	}));
}
