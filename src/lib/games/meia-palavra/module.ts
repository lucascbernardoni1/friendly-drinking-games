// Módulo do Meia palavra para a sala do servidor. Recebe as frases por parâmetro (quem importa o data.json é o
// servidor), então roda no Node para os testes. O tempo é conferido aqui, mas quem avisa que ele acabou são os
// celulares (timeline.ts).
import { drawQuestion, emptyHistory, type SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { GameModule } from '#lib/sala/module.ts';
import type { Rng } from '#lib/utils/random.ts';
import { matchesAnswer } from './match.ts';
import {
	cleanAnswer,
	DEFAULT_ROUNDS,
	DEFAULT_SECONDS,
	MAX_PLAYERS,
	MIN_PLAYERS,
	ROUND_OPTIONS,
	roundPoints,
	SECONDS_OPTIONS
} from './rules.ts';
import { CLOSE_GRACE_MS, deadlineOf, HOST_AWAY_MS } from './timeline.ts';
import type {
	MeiaPalavraAction,
	MeiaPalavraData,
	MeiaPalavraEntryView,
	MeiaPalavraPhrase,
	MeiaPalavraPlayer,
	MeiaPalavraSettings,
	MeiaPalavraState,
	MeiaPalavraView
} from './types.ts';

export type MeiaPalavraModule = GameModule<
	MeiaPalavraState,
	MeiaPalavraAction,
	MeiaPalavraView,
	SePassouHistory,
	MeiaPalavraSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isOption = (value: unknown, options: readonly number[]): value is number =>
	typeof value === 'number' && options.includes(value);

const active = (s: MeiaPalavraState): MeiaPalavraPlayer[] => s.players.filter((p) => !p.left);
const isActive = (s: MeiaPalavraState, id: string) => active(s).some((p) => p.id === id);
const answerOf = (s: MeiaPalavraState, id: string) => s.answers.find((a) => a.id === id);
const allSent = (s: MeiaPalavraState) => active(s).every((p) => answerOf(s, p.id) !== undefined);

/** Placar com a rodada revelada somada. */
function withRoundPoints(s: MeiaPalavraState): MeiaPalavraPlayer[] {
	if (s.phase !== 'revealed') return s.players;
	const { points } = roundPoints(s.answers);
	return s.players.map((p) => ({ ...p, score: p.score + (points[p.id] ?? 0) }));
}

const reveal = (s: MeiaPalavraState, now: number): MeiaPalavraState => ({ ...s, phase: 'revealed', revealedAt: now });

/** Fecha a partida. Os pontos da rodada revelada entram; a rodada ainda na escrita não conta. */
const end = (s: MeiaPalavraState): MeiaPalavraState => ({
	...s,
	phase: 'end',
	players: withRoundPoints(s),
	answers: [],
	revealedAt: null
});

/** Linhas da revelação: acertos e erros na ordem de chegada, depois quem não respondeu. */
function entriesOf(s: MeiaPalavraState): MeiaPalavraEntryView[] {
	const { points, first } = roundPoints(s.answers);
	const totals = new Map(withRoundPoints(s).map((p) => [p.id, p]));
	const answered = s.answers.map(({ id, text, matched, correct }) => ({
		id,
		name: totals.get(id)?.name ?? '',
		text,
		correct,
		byTable: matched !== correct,
		first: id === first,
		points: points[id] ?? 0,
		total: totals.get(id)?.score ?? 0
	}));
	const silent = active(s)
		.filter((p) => !answerOf(s, p.id))
		.map((p) => ({
			id: p.id,
			name: p.name,
			text: null,
			correct: false,
			byTable: false,
			first: false,
			points: 0,
			total: p.score
		}));
	return [...answered.filter((e) => e.correct), ...answered.filter((e) => !e.correct), ...silent];
}

export function createMeiaPalavraModule(data: MeiaPalavraData): MeiaPalavraModule {
	const phrases = new Map(data.phrases.map((p) => [p.id, p]));
	const categories = new Map(data.categories.map((c) => [c.id, c]));

	function phraseOf(s: MeiaPalavraState): MeiaPalavraPhrase {
		const phrase = phrases.get(s.phraseId);
		if (!phrase) throw new Error(`Meia palavra: frase desconhecida "${s.phraseId}".`);
		return phrase;
	}

	/** Próxima frase, em rodízio de categorias, com o tempo começando agora. */
	function withNewPhrase(s: MeiaPalavraState, { rng, now }: { rng: Rng; now: number }): MeiaPalavraState {
		const drawn = drawQuestion(data.phrases, s.history, rng);
		return {
			...s,
			phase: 'writing',
			turn: s.turn + 1,
			phraseId: drawn.question.id,
			openedAt: now,
			revealedAt: null,
			answers: [],
			history: drawn.history,
			restarted: drawn.restarted
		};
	}

	return {
		id: 'meia-palavra',
		minPlayers: MIN_PLAYERS,
		maxPlayers: MAX_PLAYERS,

		defaultSettings: () => ({ rounds: DEFAULT_ROUNDS, seconds: DEFAULT_SECONDS }),

		parseSettings(raw) {
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'rounds' && k !== 'seconds')) return null;
			const { rounds, seconds } = raw;
			if (!isOption(rounds, ROUND_OPTIONS) || !isOption(seconds, SECONDS_OPTIONS)) return null;
			return { rounds, seconds };
		},

		parseCarry(raw) {
			if (!isRecord(raw) || !Array.isArray(raw.used) || !Array.isArray(raw.cycle)) return null;
			return {
				used: raw.used.filter((id): id is string => typeof id === 'string' && phrases.has(id)),
				cycle: raw.cycle.filter((id): id is string => typeof id === 'string' && categories.has(id))
			};
		},

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'answer':
					return typeof raw.text === 'string' && typeof raw.auto === 'boolean'
						? { type: 'answer', text: raw.text, auto: raw.auto, turn }
						: null;
				case 'judge':
					return typeof raw.playerId === 'string' && typeof raw.correct === 'boolean'
						? { type: 'judge', playerId: raw.playerId, correct: raw.correct, turn }
						: null;
				case 'close':
				case 'skip':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			const initial: MeiaPalavraState = {
				phase: 'writing',
				players: players.map((p) => ({ id: p.id, name: p.name, score: 0, left: false })),
				round: 1,
				totalRounds: settings.rounds,
				answerMs: settings.seconds * 1000,
				turn: 0,
				phraseId: '',
				startedAt: ctx.now,
				openedAt: ctx.now,
				revealedAt: null,
				answers: [],
				history: ctx.carry ?? emptyHistory(),
				restarted: false
			};
			return withNewPhrase(initial, ctx);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a frase já mudou');
			if (!isActive(s, by.id)) return refuse('não está jogando');
			const deadline = deadlineOf(s);
			switch (action.type) {
				case 'answer': {
					if (s.phase !== 'writing') return refuse('fora da hora de escrever');
					if (answerOf(s, by.id)) return refuse('já respondeu');
					if (ctx.now > deadline + CLOSE_GRACE_MS) return refuse('o tempo acabou');
					const text = cleanAnswer(action.text);
					if (text === '') return refuse('resposta vazia');
					const matched = matchesAnswer(text, phraseOf(s));
					const onTime = !action.auto && ctx.now <= deadline;
					const next = { ...s, answers: [...s.answers, { id: by.id, text, onTime, matched, correct: matched }] };
					return { ok: true, state: allSent(next) ? reveal(next, ctx.now) : next };
				}
				case 'close':
					if (s.phase !== 'writing') return refuse('já revelou');
					if (!allSent(s) && ctx.now < deadline + CLOSE_GRACE_MS) return refuse('ainda dá tempo');
					return { ok: true, state: reveal(s, ctx.now) };
				case 'judge': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					if (!answerOf(s, action.playerId)) return refuse('essa pessoa não respondeu');
					const { playerId, correct } = action;
					return {
						ok: true,
						state: { ...s, answers: s.answers.map((a) => (a.id === playerId ? { ...a, correct } : a)) }
					};
				}
				case 'skip':
					if (!by.isHost || s.phase !== 'writing') return refuse('só o anfitrião, antes de revelar');
					return { ok: true, state: withNewPhrase(s, ctx) };
				case 'next': {
					if (s.phase !== 'revealed' || s.revealedAt === null) return refuse('ainda não revelou');
					// O módulo não sabe quem está conectado: depois da espera, vale o toque de qualquer jogador.
					if (!by.isHost && ctx.now < s.revealedAt + HOST_AWAY_MS) return refuse('só o anfitrião passa');
					if (s.round >= s.totalRounds) return { ok: true, state: end(s) };
					return {
						ok: true,
						state: withNewPhrase({ ...s, players: withRoundPoints(s), round: s.round + 1 }, ctx)
					};
				}
			}
		},

		// Sem a hora aqui, a rodada não revela: se todos os que restam enviaram, os celulares mandam `close`.
		leave(s, playerId) {
			if (s.phase === 'end' || !isActive(s, playerId)) return s;
			const next: MeiaPalavraState = {
				...s,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p)),
				answers: s.phase === 'writing' ? s.answers.filter((a) => a.id !== playerId) : s.answers
			};
			return active(next).length < MIN_PLAYERS ? end(next) : next;
		},

		finish: end,

		view(s, viewer) {
			const phrase = phraseOf(s);
			const category = categories.get(phrase.category);
			if (!category) throw new Error(`Meia palavra: categoria desconhecida "${phrase.category}".`);
			const revealed = s.phase === 'revealed';
			return {
				phase: s.phase,
				round: s.round,
				totalRounds: s.totalRounds,
				turn: s.turn,
				startedAt: s.startedAt,
				openedAt: s.openedAt,
				answerMs: s.answerMs,
				revealedAt: s.revealedAt,
				// Na escrita a resposta, a origem e o que os outros mandaram não saem do servidor.
				phrase: {
					start: phrase.start,
					categoryName: category.name,
					categoryTheme: category.theme,
					answer: revealed ? phrase.answer : null,
					source: revealed ? (phrase.source ?? null) : null
				},
				restarted: s.restarted,
				players: withRoundPoints(s).map((p) => ({ ...p, sent: answerOf(s, p.id) !== undefined })),
				me: s.players.some((p) => p.id === viewer.id) ? viewer.id : null,
				myAnswer: answerOf(s, viewer.id)?.text ?? null,
				entries: revealed ? entriesOf(s) : null,
				...(viewer.isHost && s.phase !== 'writing' && { history: s.history })
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => s.history
	};
}
