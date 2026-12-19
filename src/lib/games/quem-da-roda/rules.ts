// Regras puras do Quem da roda?: contagem da maioria, quem perde vida, sorteio por clima e placar.
// Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import type { ScoreEntry } from '#lib/types.ts';
import { randomInt, type Rng } from '#lib/utils/random.ts';
import type {
	QuemDaRodaData,
	QuemDaRodaFilter,
	QuemDaRodaLevel,
	QuemDaRodaPlayer,
	QuemDaRodaPrompt,
	QuemDaRodaRawData,
	QuemDaRodaRoundResult,
	VoteTally
} from './types.ts';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const STARTING_LIVES = 3;

export const LEVEL_FILTERS: readonly QuemDaRodaFilter[] = ['tudo', 'leve', 'picante'];
export const DEFAULT_LEVEL: QuemDaRodaFilter = 'tudo';

export function isLevelFilter(value: unknown): value is QuemDaRodaFilter {
	return typeof value === 'string' && (LEVEL_FILTERS as readonly string[]).includes(value);
}

export function levelLabel(level: QuemDaRodaFilter): string {
	switch (level) {
		case 'leve':
			return 'De boa';
		case 'picante':
			return 'Picante';
		default:
			return 'Tudo';
	}
}

/**
 * Calcula a apuração da rodada:
 * - Todos os ativos (`!left`, inclusive quem zerou vidas e virou júri) votam e formam a maioria da roda.
 * - Quem votou num alvo empatado no topo dos votos está na maioria e escapa.
 * - Vivos que votaram fora da maioria (ou não votaram) perdem 1 vida.
 * - Se todos os vivos perderiam juntos na mesma rodada, ninguém perde vida (evita acabar sem vencedor).
 */
export function buildRoundResult(
	players: readonly Pick<QuemDaRodaPlayer, 'id' | 'name' | 'lives' | 'left'>[],
	votes: Readonly<Record<string, string>>
): QuemDaRodaRoundResult {
	const nameById = new Map(players.map((p) => [p.id, p.name]));
	const active = players.filter((p) => !p.left);
	const alive = active.filter((p) => p.lives > 0);

	const votersByTarget = new Map<string, string[]>();
	const missing: Pick<QuemDaRodaPlayer, 'id' | 'name'>[] = [];

	for (const p of active) {
		const targetId = votes[p.id];
		if (!targetId) {
			missing.push(p);
			continue;
		}
		const list = votersByTarget.get(targetId);
		if (list) list.push(p.id);
		else votersByTarget.set(targetId, [p.id]);
	}

	let maxVotes = 0;
	for (const list of votersByTarget.values()) {
		if (list.length > maxVotes) maxVotes = list.length;
	}

	const majoritySet = new Set<string>();
	if (maxVotes > 0) {
		for (const [targetId, list] of votersByTarget.entries()) {
			if (list.length === maxVotes) majoritySet.add(targetId);
		}
	}

	const tallies: VoteTally[] = [...votersByTarget.entries()].map(([targetId, voterIds]) => ({
		targetId,
		targetName: nameById.get(targetId) ?? targetId,
		voterIds,
		voterNames: voterIds.map((id) => nameById.get(id) ?? id),
		isMajority: majoritySet.has(targetId)
	}));
	tallies.sort((a, b) => b.voterIds.length - a.voterIds.length);

	const rawLosers = alive
		.filter((p) => {
			const choice = votes[p.id];
			return choice === undefined || !majoritySet.has(choice);
		})
		.map((p) => p.id);

	// Se todos os vivos perderiam juntos (ou ninguém votou), ninguém perde vida.
	const losers = rawLosers.length === alive.length ? [] : rawLosers;

	return {
		tallies,
		majorityTargetIds: tallies.filter((t) => t.isMajority).map((t) => t.targetId),
		losers,
		missingIds: missing.map((p) => p.id),
		missingNames: missing.map((p) => p.name)
	};
}

export interface DrawnPrompt {
	prompt: QuemDaRodaPrompt;
	used: string[];
	restarted: boolean;
}

/** Sorteia uma pergunta dentro do filtro escolhido, sem repetir até zerar as perguntas daquele filtro. */
export function drawPrompt(
	prompts: readonly QuemDaRodaPrompt[],
	filter: QuemDaRodaFilter,
	used: readonly string[],
	rng: Rng
): DrawnPrompt {
	const eligible = filter === 'tudo' ? prompts : prompts.filter((p) => p.level === filter);
	if (eligible.length === 0) throw new Error(`Quem da roda?: nenhuma pergunta para o clima "${filter}".`);

	const usedSet = new Set(used);
	let pool = eligible.filter((p) => !usedSet.has(p.id));
	let nextUsed = [...used];
	let restarted = false;

	if (pool.length === 0) {
		pool = [...eligible];
		// Limpa apenas os ids desse filtro para não perder o histórico do outro se trocar depois.
		const eligibleIds = new Set(eligible.map((p) => p.id));
		nextUsed = used.filter((id) => !eligibleIds.has(id));
		restarted = eligible.some((p) => usedSet.has(p.id));
	}

	const prompt = pool[randomInt(pool.length, rng)]!;
	nextUsed.push(prompt.id);
	return { prompt, used: nextUsed, restarted };
}

/** Placar final: vivos na frente (mais vidas, melhor), depois quem sobreviveu mais rodadas. */
export function scoreEntries(players: readonly QuemDaRodaPlayer[]): ScoreEntry[] {
	return players.map((p) => ({
		name: p.name,
		score: p.eliminatedRound === null ? 1000 + p.lives : p.eliminatedRound
	}));
}

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LEVELS: readonly QuemDaRodaLevel[] = ['leve', 'picante'];

function isLevel(value: string): value is QuemDaRodaLevel {
	return (LEVELS as readonly string[]).includes(value);
}

/** Valida o data.json em tempo de build. */
export function validateQuemDaRodaData(data: QuemDaRodaRawData): QuemDaRodaData {
	if (data.prompts.length === 0) throw new Error('quem-da-roda/data.json: nenhuma pergunta.');

	const prompts: QuemDaRodaPrompt[] = [];
	const seenIds = new Set<string>();
	const seenTexts = new Set<string>();

	data.prompts.forEach((p, i) => {
		const where = `quem-da-roda/data.json: pergunta ${i + 1} ("${p.id}")`;
		if (!KEBAB_CASE.test(p.id)) throw new Error(`${where} tem id fora do formato kebab-case.`);
		if (seenIds.has(p.id)) throw new Error(`${where} tem id repetido.`);
		seenIds.add(p.id);

		if (!isLevel(p.level)) throw new Error(`${where} tem nível inválido "${p.level}".`);
		const text = p.text.trim();
		if (text === '') throw new Error(`${where} está vazia.`);
		if (seenTexts.has(text)) throw new Error(`${where} está repetida.`);
		seenTexts.add(text);

		prompts.push({ id: p.id, level: p.level, text });
	});

	for (const level of LEVELS) {
		if (!prompts.some((p) => p.level === level)) {
			throw new Error(`quem-da-roda/data.json: nenhuma pergunta no nível "${level}".`);
		}
	}

	return { prompts };
}
