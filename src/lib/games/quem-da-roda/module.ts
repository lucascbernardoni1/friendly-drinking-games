// Módulo do Quem da roda? para a sala do servidor. Recebe as perguntas por parâmetro (quem importa o
// data.json é o servidor), então roda no Node para os testes.
import type { GameModule } from '#lib/sala/module.ts';
import type { Rng } from '#lib/utils/random.ts';
import {
	DEFAULT_LEVEL,
	MAX_PLAYERS,
	MIN_PLAYERS,
	STARTING_LIVES,
	buildRoundResult,
	drawPrompt,
	isLevelFilter
} from './rules.ts';
import type {
	QuemDaRodaAction,
	QuemDaRodaCarry,
	QuemDaRodaData,
	QuemDaRodaPlayer,
	QuemDaRodaPrompt,
	QuemDaRodaSettings,
	QuemDaRodaState,
	QuemDaRodaView
} from './types.ts';

export type QuemDaRodaModule = GameModule<
	QuemDaRodaState,
	QuemDaRodaAction,
	QuemDaRodaView,
	QuemDaRodaCarry,
	QuemDaRodaSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isActive = (p: QuemDaRodaPlayer) => !p.left;
const isAlive = (p: QuemDaRodaPlayer) => !p.left && p.lives > 0;
const hasVote = (s: QuemDaRodaState, id: string) => Object.hasOwn(s.votes, id);

export function createQuemDaRodaModule(data: QuemDaRodaData): QuemDaRodaModule {
	if (data.prompts.length === 0) throw new Error('Quem da roda?: nenhuma pergunta para sortear.');

	const promptsById = new Map<string, QuemDaRodaPrompt>(data.prompts.map((p) => [p.id, p]));

	function promptOf(s: QuemDaRodaState): QuemDaRodaPrompt {
		const item = promptsById.get(s.promptId);
		if (!item) throw new Error(`Quem da roda?: pergunta desconhecida "${s.promptId}".`);
		return item;
	}

	function allActiveVoted(s: QuemDaRodaState): boolean {
		const active = s.players.filter(isActive);
		return active.length > 0 && active.every((p) => hasVote(s, p.id));
	}

	function withNewPrompt(s: QuemDaRodaState, rng: Rng): QuemDaRodaState {
		const drawn = drawPrompt(data.prompts, s.level, s.used, rng);
		return {
			...s,
			turn: s.turn + 1,
			promptId: drawn.prompt.id,
			votes: {},
			result: null,
			used: drawn.used,
			restarted: drawn.restarted
		};
	}

	function reveal(s: QuemDaRodaState): QuemDaRodaState {
		const result = buildRoundResult(s.players, s.votes);
		const loserSet = new Set(result.losers);
		const players = s.players.map((p) => {
			if (!loserSet.has(p.id)) return p;
			const lives = Math.max(0, p.lives - 1);
			return { ...p, lives, eliminatedRound: lives === 0 ? s.round : null };
		});
		return {
			...s,
			phase: 'revealed',
			turn: s.turn + 1,
			players,
			result
		};
	}

	return {
		id: 'quem-da-roda',
		minPlayers: MIN_PLAYERS,
		maxPlayers: MAX_PLAYERS,

		defaultSettings: () => ({ level: DEFAULT_LEVEL }),

		parseSettings(raw) {
			if (raw === undefined) return { level: DEFAULT_LEVEL };
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'level')) return null;
			return isLevelFilter(raw.level) ? { level: raw.level } : null;
		},

		parseCarry: () => null,

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'vote':
					return typeof raw.targetId === 'string' && raw.targetId !== ''
						? { type: 'vote', targetId: raw.targetId, turn }
						: null;
				case 'reveal':
				case 'skip':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			const initial: QuemDaRodaState = {
				phase: 'voting',
				level: settings.level,
				players: players.map((p) => ({
					id: p.id,
					name: p.name,
					lives: STARTING_LIVES,
					eliminatedRound: null,
					left: false
				})),
				round: 1,
				turn: 0,
				promptId: '',
				votes: {},
				result: null,
				used: ctx.carry?.used ?? [],
				restarted: false
			};
			return withNewPrompt(initial, ctx.rng);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a pergunta já mudou');
			switch (action.type) {
				case 'vote': {
					if (s.phase !== 'voting') return refuse('fora da hora de votar');
					const voter = s.players.find((p) => p.id === by.id);
					if (!voter || voter.left) return refuse('não está na partida');
					if (hasVote(s, by.id)) return refuse('já votou');
					const target = s.players.find((p) => p.id === action.targetId);
					if (!target || target.left) return refuse('alvo fora da roda');
					const next: QuemDaRodaState = {
						...s,
						votes: { ...s.votes, [by.id]: target.id }
					};
					return { ok: true, state: allActiveVoted(next) ? reveal(next) : next };
				}
				case 'reveal':
					if (!by.isHost || s.phase !== 'voting') return refuse('só o anfitrião, durante a votação');
					return { ok: true, state: reveal(s) };
				case 'skip':
					if (!by.isHost || s.phase !== 'voting') return refuse('só o anfitrião, durante a votação');
					return { ok: true, state: withNewPrompt(s, ctx.rng) };
				case 'next': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					if (s.players.filter(isAlive).length <= 1 || s.players.filter(isActive).length < MIN_PLAYERS) {
						return { ok: true, state: { ...s, phase: 'end', turn: s.turn + 1, result: null } };
					}
					return {
						ok: true,
						state: withNewPrompt({ ...s, phase: 'voting', round: s.round + 1 }, ctx.rng)
					};
				}
			}
		},

		leave(s, playerId) {
			const player = s.players.find((p) => p.id === playerId);
			if (!player || player.left || s.phase === 'end') return s;
			const votes = { ...s.votes };
			delete votes[playerId];
			const next: QuemDaRodaState = {
				...s,
				votes,
				players: s.players.map((p) =>
					p.id === playerId
						? { ...p, lives: 0, eliminatedRound: p.eliminatedRound ?? s.round, left: true }
						: p
				)
			};
			if (next.players.filter(isAlive).length <= 1 || next.players.filter(isActive).length < MIN_PLAYERS) {
				return { ...next, phase: 'end', turn: s.turn + 1, result: null };
			}
			if (next.phase === 'voting' && allActiveVoted(next)) return reveal(next);
			return next;
		},

		finish: (s) => ({ ...s, phase: 'end', turn: s.turn + 1, result: null }),

		view(s, viewer) {
			const item = promptOf(s);
			const isPlayer = s.players.some((p) => p.id === viewer.id);
			return {
				phase: s.phase,
				level: s.level,
				round: s.round,
				turn: s.turn,
				prompt: {
					id: item.id,
					text: item.text,
					level: item.level
				},
				restarted: s.restarted,
				players: s.players.map((p) => ({ ...p, voted: hasVote(s, p.id) })),
				isPlayer,
				myVote: isPlayer && s.phase === 'voting' && hasVote(s, viewer.id) ? (s.votes[viewer.id] ?? null) : null,
				// Em voting nenhum voto alheio sai do servidor.
				result: s.phase === 'revealed' ? s.result : null
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => ({ used: s.used })
	};
}
