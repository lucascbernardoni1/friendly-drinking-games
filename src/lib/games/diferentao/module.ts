// Módulo do Diferentão para a sala do servidor. Recebe as perguntas por parâmetro (quem importa o data.json é o
// servidor), então roda no Node para os testes. O relógio é o do Meia palavra: o tempo é conferido aqui, mas quem
// avisa que ele acabou são os aparelhos.
import { CLOSE_GRACE_MS, deadlineOf, HOST_AWAY_MS } from '#lib/games/meia-palavra/timeline.ts';
import { drawQuestion, emptyHistory, type SePassouHistory } from '#lib/games/se-passou/draw.ts';
import { groupAnswers, groupLabel } from '#lib/games/vai-na-onda/group.ts';
import {
	cleanAnswer,
	DEFAULT_ROUNDS,
	DEFAULT_SECONDS,
	MAX_PLAYERS,
	MIN_PLAYERS,
	ROUND_OPTIONS,
	SECONDS_OPTIONS
} from '#lib/games/vai-na-onda/rules.ts';
import type { VaiNaOndaData, VaiNaOndaPrompt } from '#lib/games/vai-na-onda/types.ts';
import type { GameModule } from '#lib/sala/module.ts';
import type { Rng } from '#lib/utils/random.ts';
import { roundPoints, splitGroup } from './rules.ts';
import type {
	DiferentaoAction,
	DiferentaoGroupView,
	DiferentaoPlayer,
	DiferentaoSettings,
	DiferentaoState,
	DiferentaoView
} from './types.ts';

export type DiferentaoModule = GameModule<
	DiferentaoState,
	DiferentaoAction,
	DiferentaoView,
	SePassouHistory,
	DiferentaoSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isOption = (value: unknown, options: readonly number[]): value is number =>
	typeof value === 'number' && options.includes(value);

const active = (s: DiferentaoState): DiferentaoPlayer[] => s.players.filter((p) => !p.left);
const isActive = (s: DiferentaoState, id: string) => active(s).some((p) => p.id === id);
const answerOf = (s: DiferentaoState, id: string) => s.answers.find((a) => a.id === id);
const allSent = (s: DiferentaoState) => active(s).every((p) => answerOf(s, p.id) !== undefined);
const hasGroup = (s: DiferentaoState, group: string) => s.answers.some((a) => a.group === group);

/** Placar com a rodada revelada somada. */
function withRoundPoints(s: DiferentaoState): DiferentaoPlayer[] {
	if (s.phase !== 'revealed') return s.players;
	const points = roundPoints(s.answers);
	return s.players.map((p) => ({ ...p, score: p.score + (points[p.id] ?? 0) }));
}

/** Revela: cada resposta ganha o grupo do app. */
function reveal(s: DiferentaoState, now: number): DiferentaoState {
	const groups = groupAnswers(s.answers);
	return {
		...s,
		phase: 'revealed',
		revealedAt: now,
		answers: s.answers.map((a) => ({ ...a, auto: groups[a.id]!, group: groups[a.id]! }))
	};
}

/** Fecha a partida. Os pontos da rodada revelada entram; a rodada ainda na escrita não conta. */
const end = (s: DiferentaoState): DiferentaoState => ({
	...s,
	phase: 'end',
	players: withRoundPoints(s),
	answers: [],
	revealedAt: null
});

/**
 * Grupos da revelação: únicos primeiro, depois os repetidos, do maior para o menor (empate: quem chegou primeiro).
 * A validade não entra na ordem: o card que o anfitrião acabou de invalidar fica no lugar.
 */
function groupsOf(s: DiferentaoState): DiferentaoGroupView[] {
	const names = new Map(s.players.map((p) => [p.id, p.name]));
	const points = roundPoints(s.answers);
	const ids = [...new Set(s.answers.map((a) => a.group).filter((g) => g !== null))];
	const rank = (g: DiferentaoGroupView) => (g.members.length === 1 ? Infinity : g.members.length);
	return ids
		.map((id) => {
			const answers = s.answers.filter((a) => a.group === id);
			const texts = answers.map((a) => a.text);
			return {
				id,
				label: groupLabel(texts),
				texts: [...new Set(texts)],
				members: answers.map((a) => ({ id: a.id, name: names.get(a.id) ?? '' })),
				points: points[answers[0]!.id] ?? 0,
				valid: answers.every((a) => a.valid),
				splittable: splitGroup(s.answers, id) !== null
			};
		})
		.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)));
}

export function createDiferentaoModule(data: VaiNaOndaData): DiferentaoModule {
	const prompts = new Map(data.prompts.map((p) => [p.id, p]));
	const categories = new Map(data.categories.map((c) => [c.id, c]));

	function promptOf(s: DiferentaoState): VaiNaOndaPrompt {
		const prompt = prompts.get(s.promptId);
		if (!prompt) throw new Error(`Diferentão: pergunta desconhecida "${s.promptId}".`);
		return prompt;
	}

	/** Próxima pergunta, em rodízio de categorias, com o tempo começando agora. */
	function withNewPrompt(s: DiferentaoState, { rng, now }: { rng: Rng; now: number }): DiferentaoState {
		const drawn = drawQuestion(data.prompts, s.history, rng);
		return {
			...s,
			phase: 'writing',
			turn: s.turn + 1,
			promptId: drawn.question.id,
			openedAt: now,
			revealedAt: null,
			answers: [],
			history: drawn.history,
			restarted: drawn.restarted
		};
	}

	return {
		id: 'diferentao',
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
				used: raw.used.filter((id): id is string => typeof id === 'string' && prompts.has(id)),
				cycle: raw.cycle.filter((id): id is string => typeof id === 'string' && categories.has(id))
			};
		},

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'answer':
					return typeof raw.text === 'string' ? { type: 'answer', text: raw.text, turn } : null;
				case 'merge':
					return typeof raw.from === 'string' && typeof raw.into === 'string'
						? { type: 'merge', from: raw.from, into: raw.into, turn }
						: null;
				case 'judge':
					return typeof raw.group === 'string' && typeof raw.valid === 'boolean'
						? { type: 'judge', group: raw.group, valid: raw.valid, turn }
						: null;
				case 'split':
					return typeof raw.group === 'string' ? { type: 'split', group: raw.group, turn } : null;
				case 'close':
				case 'skip':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			const initial: DiferentaoState = {
				phase: 'writing',
				players: players.map((p) => ({ id: p.id, name: p.name, score: 0, left: false })),
				round: 1,
				totalRounds: settings.rounds,
				answerMs: settings.seconds * 1000,
				turn: 0,
				promptId: '',
				startedAt: ctx.now,
				openedAt: ctx.now,
				revealedAt: null,
				answers: [],
				history: ctx.carry ?? emptyHistory(),
				restarted: false
			};
			return withNewPrompt(initial, ctx);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a pergunta já mudou');
			if (!isActive(s, by.id)) return refuse('não está jogando');
			const deadline = deadlineOf(s);
			switch (action.type) {
				case 'answer': {
					if (s.phase !== 'writing') return refuse('fora da hora de escrever');
					if (answerOf(s, by.id)) return refuse('já respondeu');
					if (ctx.now > deadline + CLOSE_GRACE_MS) return refuse('o tempo acabou');
					const text = cleanAnswer(action.text);
					if (text === '') return refuse('resposta vazia');
					const next = { ...s, answers: [...s.answers, { id: by.id, text, auto: null, group: null, valid: true }] };
					return { ok: true, state: allSent(next) ? reveal(next, ctx.now) : next };
				}
				case 'close':
					if (s.phase !== 'writing') return refuse('já revelou');
					if (!allSent(s) && ctx.now < deadline + CLOSE_GRACE_MS) return refuse('ainda dá tempo');
					return { ok: true, state: reveal(s, ctx.now) };
				case 'merge': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					const { from, into } = action;
					const target = s.answers.find((a) => a.group === into);
					if (from === into || !hasGroup(s, from) || !target) return refuse('grupo inválido');
					// Quem entra num grupo assume a validade dele.
					const joined = { group: into, valid: target.valid };
					return {
						ok: true,
						state: { ...s, answers: s.answers.map((a) => (a.group === from ? { ...a, ...joined } : a)) }
					};
				}
				case 'judge': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					const { group, valid } = action;
					if (!s.answers.some((a) => a.group === group && a.valid !== valid)) return refuse('nada para mudar');
					return {
						ok: true,
						state: { ...s, answers: s.answers.map((a) => (a.group === group ? { ...a, valid } : a)) }
					};
				}
				case 'split': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					const answers = splitGroup(s.answers, action.group);
					return answers ? { ok: true, state: { ...s, answers } } : refuse('nada para separar');
				}
				case 'skip':
					if (!by.isHost || s.phase !== 'writing') return refuse('só o anfitrião, antes de revelar');
					return { ok: true, state: withNewPrompt(s, ctx) };
				case 'next': {
					if (s.phase !== 'revealed' || s.revealedAt === null) return refuse('ainda não revelou');
					// O módulo não sabe quem está conectado: depois da espera, vale o toque de qualquer jogador.
					if (!by.isHost && ctx.now < s.revealedAt + HOST_AWAY_MS) return refuse('só o anfitrião passa');
					if (s.round >= s.totalRounds) return { ok: true, state: end(s) };
					return {
						ok: true,
						state: withNewPrompt({ ...s, players: withRoundPoints(s), round: s.round + 1 }, ctx)
					};
				}
			}
		},

		// Sem a hora aqui, a rodada não revela: se todos os que restam enviaram, os aparelhos mandam `close`.
		leave(s, playerId) {
			if (s.phase === 'end' || !isActive(s, playerId)) return s;
			const next: DiferentaoState = {
				...s,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p)),
				answers: s.phase === 'writing' ? s.answers.filter((a) => a.id !== playerId) : s.answers
			};
			return active(next).length < MIN_PLAYERS ? end(next) : next;
		},

		finish: end,

		view(s, viewer) {
			const prompt = promptOf(s);
			const category = categories.get(prompt.category);
			if (!category) throw new Error(`Diferentão: categoria desconhecida "${prompt.category}".`);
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
				prompt: { text: prompt.text, categoryName: category.name, categoryTheme: category.theme },
				restarted: s.restarted,
				players: withRoundPoints(s).map((p) => ({ ...p, sent: answerOf(s, p.id) !== undefined })),
				me: s.players.some((p) => p.id === viewer.id) ? viewer.id : null,
				myAnswer: answerOf(s, viewer.id)?.text ?? null,
				// Na escrita o que os outros mandaram não sai do servidor.
				groups: revealed ? groupsOf(s) : null,
				silent: revealed
					? active(s)
							.filter((p) => !answerOf(s, p.id))
							.map((p) => ({ id: p.id, name: p.name }))
					: null,
				...(viewer.isHost && s.phase !== 'writing' && { history: s.history })
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => s.history
	};
}
