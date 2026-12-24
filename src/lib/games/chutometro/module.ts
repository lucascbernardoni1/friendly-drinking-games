// Módulo do Chutômetro para a sala do servidor. Recebe as perguntas por parâmetro (quem importa o
// data.json é o servidor), então roda no Node para os testes.
import type { GameModule } from '#lib/sala/module.ts';
import { drawQuestion, emptyHistory, type SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { SePassouCategory, SePassouData, SePassouQuestion } from '#lib/games/se-passou/types.ts';
import type { Rng } from '#lib/utils/random.ts';
import { STARTING_LIVES, buildRoundResult, toCents } from './rules.ts';
import type {
	ChutometroAction,
	ChutometroPlayer,
	ChutometroQuestionView,
	ChutometroSettings,
	ChutometroState,
	ChutometroView
} from './types.ts';

export type ChutometroModule = GameModule<
	ChutometroState,
	ChutometroAction,
	ChutometroView,
	SePassouHistory,
	ChutometroSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isAlive = (p: ChutometroPlayer) => p.lives > 0;
const hasGuess = (s: ChutometroState, id: string) => Object.hasOwn(s.guesses, id);

export function createChutometroModule(data: SePassouData): ChutometroModule {
	const questions = new Map(data.questions.map((q) => [q.id, q]));
	const categories = new Map<string, SePassouCategory>(data.categories.map((c) => [c.id, c]));

	function questionOf(s: ChutometroState): SePassouQuestion {
		const q = questions.get(s.questionId);
		if (!q) throw new Error(`Chutômetro: pergunta desconhecida "${s.questionId}".`);
		return q;
	}

	/** Próxima pergunta pelo histórico (rodízio de categorias do Se passou), já com chutes zerados. */
	function withNewQuestion(s: ChutometroState, rng: Rng): ChutometroState {
		const drawn = drawQuestion(data.questions, s.history, rng);
		return {
			...s,
			turn: s.turn + 1,
			questionId: drawn.question.id,
			history: drawn.history,
			restarted: drawn.restarted,
			guesses: {},
			result: null
		};
	}

	function reveal(s: ChutometroState): ChutometroState {
		const result = buildRoundResult(s.players.filter(isAlive), s.guesses, questionOf(s).answer);
		const players = s.players.map((p) => {
			if (!result.losers.includes(p.id)) return p;
			const lives = p.lives - 1;
			return { ...p, lives, eliminatedRound: lives === 0 ? s.round : null };
		});
		return { ...s, phase: 'revealed', players, result };
	}

	function allAliveSent(s: ChutometroState): boolean {
		const alive = s.players.filter(isAlive);
		return alive.length > 0 && alive.every((p) => hasGuess(s, p.id));
	}

	return {
		id: 'chutometro',
		minPlayers: 2,
		maxPlayers: 12,

		defaultSettings: () => ({}),

		parseSettings(raw) {
			if (raw === undefined) return {};
			return isRecord(raw) && Object.keys(raw).length === 0 ? {} : null;
		},

		parseCarry(raw) {
			if (!isRecord(raw) || !Array.isArray(raw.used) || !Array.isArray(raw.cycle)) return null;
			return {
				used: raw.used.filter((id): id is string => typeof id === 'string' && questions.has(id)),
				cycle: raw.cycle.filter((id): id is string => typeof id === 'string' && categories.has(id))
			};
		},

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'guess':
					return typeof raw.value === 'number' && Number.isFinite(raw.value)
						? { type: 'guess', value: raw.value, turn }
						: null;
				case 'reveal':
				case 'skip':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, _settings, ctx) {
			const initial: ChutometroState = {
				phase: 'guessing',
				players: players.map((p) => ({
					id: p.id,
					name: p.name,
					lives: STARTING_LIVES,
					eliminatedRound: null,
					left: false
				})),
				round: 1,
				turn: 0,
				questionId: '',
				guesses: {},
				result: null,
				history: ctx.carry ?? emptyHistory(),
				restarted: false
			};
			return withNewQuestion(initial, ctx.rng);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a pergunta já mudou');
			switch (action.type) {
				case 'guess': {
					if (s.phase !== 'guessing') return refuse('fora da hora de chutar');
					const player = s.players.find((p) => p.id === by.id);
					if (!player || !isAlive(player)) return refuse('não está jogando');
					if (hasGuess(s, by.id)) return refuse('já chutou');
					const next = { ...s, guesses: { ...s.guesses, [by.id]: toCents(action.value) / 100 } };
					return { ok: true, state: allAliveSent(next) ? reveal(next) : next };
				}
				case 'reveal':
					if (!by.isHost || s.phase !== 'guessing') return refuse('só o anfitrião, durante a rodada');
					return { ok: true, state: reveal(s) };
				case 'skip':
					if (!by.isHost || s.phase !== 'guessing') return refuse('só o anfitrião, durante a rodada');
					return { ok: true, state: withNewQuestion(s, ctx.rng) };
				case 'next': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					if (s.players.filter(isAlive).length <= 1) return { ok: true, state: { ...s, phase: 'end' } };
					return { ok: true, state: withNewQuestion({ ...s, round: s.round + 1, phase: 'guessing' }, ctx.rng) };
				}
			}
		},

		leave(s, playerId) {
			const player = s.players.find((p) => p.id === playerId);
			if (!player || !isAlive(player) || s.phase === 'end') return s;
			const guesses = { ...s.guesses };
			delete guesses[playerId];
			const next: ChutometroState = {
				...s,
				guesses,
				players: s.players.map((p) =>
					p.id === playerId ? { ...p, lives: 0, eliminatedRound: s.round, left: true } : p
				)
			};
			if (next.players.filter(isAlive).length <= 1) return { ...next, phase: 'end' };
			if (next.phase === 'guessing' && allAliveSent(next)) return reveal(next);
			return next;
		},

		finish: (s) => ({ ...s, phase: 'end' }),

		view(s, viewer) {
			const q = questionOf(s);
			const category = categories.get(q.category);
			if (!category) throw new Error(`Chutômetro: categoria desconhecida "${q.category}".`);
			const question: ChutometroQuestionView = {
				text: q.question,
				categoryName: category.name,
				categoryTheme: category.theme,
				...(q.unit !== undefined && { unit: q.unit }),
				...(q.asOf !== undefined && { asOf: q.asOf })
			};
			return {
				phase: s.phase,
				round: s.round,
				turn: s.turn,
				question,
				restarted: s.restarted,
				players: s.players.map((p) => ({ ...p, sent: hasGuess(s, p.id) })),
				isPlayer: s.players.some((p) => p.id === viewer.id),
				myGuess: hasGuess(s, viewer.id) ? (s.guesses[viewer.id] ?? null) : null,
				// Em guessing a resposta e os chutes alheios não saem do servidor.
				result: s.phase === 'guessing' ? null : s.result,
				...(viewer.isHost && { history: s.history })
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => s.history
	};
}
