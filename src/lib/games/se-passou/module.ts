// Módulo do Se passou para a sala do servidor. Os chutes são falados: o servidor só sabe quem tocou em
// "Se passou!" e quem o anfitrião escolheu para perder a vida. Recebe as perguntas por parâmetro (quem
// importa o data.json é o servidor), então roda no Node para os testes.
import type { GameModule } from '#lib/sala/module.ts';
import type { Rng } from '#lib/utils/random.ts';
import { drawQuestion, emptyHistory, type SePassouHistory } from './draw.ts';
import { STARTING_LIVES } from './rules.ts';
import type {
	SePassouData,
	SePassouQuestion,
	SePassouSalaAction,
	SePassouSalaPlayer,
	SePassouSalaSettings,
	SePassouSalaState,
	SePassouSalaView
} from './types.ts';

export type SePassouModule = GameModule<
	SePassouSalaState,
	SePassouSalaAction,
	SePassouSalaView,
	SePassouHistory,
	SePassouSalaSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isAlive = (p: SePassouSalaPlayer) => p.lives > 0;
const aliveCount = (s: SePassouSalaState) => s.players.filter(isAlive).length;

export function createSePassouModule(data: SePassouData): SePassouModule {
	const questions = new Map(data.questions.map((q) => [q.id, q]));
	const categories = new Map(data.categories.map((c) => [c.id, c]));

	function questionOf(s: SePassouSalaState): SePassouQuestion {
		const q = questions.get(s.questionId);
		if (!q) throw new Error(`Se passou: pergunta desconhecida "${s.questionId}".`);
		return q;
	}

	/** Próxima pergunta pelo histórico, com a resposta escondida de novo. */
	function withNewQuestion(s: SePassouSalaState, rng: Rng): SePassouSalaState {
		const drawn = drawQuestion(data.questions, s.history, rng);
		return {
			...s,
			phase: 'question',
			turn: s.turn + 1,
			questionId: drawn.question.id,
			calledBy: null,
			loserId: null,
			history: drawn.history,
			restarted: drawn.restarted
		};
	}

	return {
		id: 'se-passou',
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
				case 'lose':
					return typeof raw.playerId === 'string' ? { type: 'lose', playerId: raw.playerId, turn } : null;
				case 'call':
				case 'skip':
				case 'spare':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, _settings, ctx) {
			const initial: SePassouSalaState = {
				phase: 'question',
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
				calledBy: null,
				loserId: null,
				history: ctx.carry ?? emptyHistory(),
				restarted: false
			};
			return withNewQuestion(initial, ctx.rng);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a pergunta já mudou');
			if (action.type === 'call') {
				if (s.phase !== 'question') return refuse('a resposta já apareceu');
				if (!s.players.some((p) => p.id === by.id && isAlive(p))) return refuse('não está jogando');
				return { ok: true, state: { ...s, phase: 'revealed', calledBy: by.id } };
			}
			// O anfitrião decide mesmo depois de perder todas as vidas.
			if (!by.isHost) return refuse('só o anfitrião');
			switch (action.type) {
				case 'skip':
					if (s.phase !== 'question') return refuse('a resposta já apareceu');
					return { ok: true, state: withNewQuestion(s, ctx.rng) };
				case 'lose': {
					if (s.phase !== 'revealed') return refuse('fora da hora de tirar vida');
					if (!s.players.some((p) => p.id === action.playerId && isAlive(p))) return refuse('não está jogando');
					const players = s.players.map((p) => {
						if (p.id !== action.playerId) return p;
						const lives = p.lives - 1;
						return { ...p, lives, eliminatedRound: lives === 0 ? s.round : null };
					});
					return { ok: true, state: { ...s, phase: 'result', players, loserId: action.playerId } };
				}
				case 'spare':
					if (s.phase !== 'revealed') return refuse('fora da hora de tirar vida');
					return { ok: true, state: { ...s, phase: 'result', loserId: null } };
				case 'next':
					if (s.phase !== 'result') return refuse('falta decidir quem perde');
					if (aliveCount(s) <= 1) return { ok: true, state: { ...s, phase: 'end' } };
					return { ok: true, state: withNewQuestion({ ...s, round: s.round + 1 }, ctx.rng) };
			}
		},

		leave(s, playerId) {
			const player = s.players.find((p) => p.id === playerId);
			if (!player || !isAlive(player) || s.phase === 'end') return s;
			// Já tinha ganhado (tela do último resultado): sair não tira a vitória.
			if (aliveCount(s) <= 1) return { ...s, phase: 'end' };
			const next: SePassouSalaState = {
				...s,
				players: s.players.map((p) =>
					p.id === playerId ? { ...p, lives: 0, eliminatedRound: s.round, left: true } : p
				)
			};
			return aliveCount(next) <= 1 ? { ...next, phase: 'end' } : next;
		},

		finish: (s) => ({ ...s, phase: 'end' }),

		view(s, viewer) {
			const q = questionOf(s);
			const category = categories.get(q.category);
			if (!category) throw new Error(`Se passou: categoria desconhecida "${q.category}".`);
			return {
				phase: s.phase,
				round: s.round,
				turn: s.turn,
				question: {
					text: q.question,
					categoryName: category.name,
					categoryColor: category.color,
					...(q.unit !== undefined && { unit: q.unit }),
					...(q.asOf !== undefined && { asOf: q.asOf })
				},
				// Antes do toque a resposta não sai do servidor, nem para o anfitrião.
				answer: s.calledBy === null ? null : q.answer,
				calledBy: s.calledBy,
				loserId: s.loserId,
				restarted: s.restarted,
				players: s.players,
				...(viewer.isHost && { history: s.history })
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => s.history
	};
}
