import type { RankedEntry, ScoreEntry } from '#lib/types.ts';

/**
 * Ordena por pontuação (maior primeiro) e atribui posições no estilo "1, 1, 3":
 * jogadores empatados dividem a posição. Empates mantêm a ordem original.
 */
export function rankEntries(entries: readonly ScoreEntry[]): RankedEntry[] {
	const sorted = [...entries].sort((a, b) => b.score - a.score);
	return sorted.map((entry) => ({
		...entry,
		rank: sorted.findIndex((other) => other.score === entry.score) + 1
	}));
}
