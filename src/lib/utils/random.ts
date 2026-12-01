/** Gerador de números aleatórios em [0, 1), como `Math.random`. Injetável para sorteios com semente. */
export type Rng = () => number;

/** Retorna uma cópia embaralhada do array (Fisher–Yates). Não altera o original. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[result[i], result[j]] = [result[j] as T, result[i] as T];
	}
	return result;
}

/** Inteiro aleatório em [0, max). */
export function randomInt(max: number, rng: Rng = Math.random): number {
	return Math.floor(rng() * max);
}
