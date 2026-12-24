// Módulo do Caô para a sala do servidor. Recebe os prompts por parâmetro (quem importa o
// data.json é o servidor), então roda no Node para os testes.
import type { GameModule } from '#lib/sala/module.ts';
import { randomInt, type Rng } from '#lib/utils/random.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';
import {
	DEFAULT_ROUNDS,
	MAX_PLAYERS,
	MIN_PLAYERS,
	buildRoundResult,
	buildVotingOptions,
	drawPrompt,
	formatBluff,
	isRoundOption,
	matchesTruth
} from './rules.ts';
import type {
	CaoAction,
	CaoCarry,
	CaoCategory,
	CaoData,
	CaoPlayer,
	CaoPrompt,
	CaoSettings,
	CaoState,
	CaoView
} from './types.ts';

export type CaoModule = GameModule<CaoState, CaoAction, CaoView, CaoCarry, CaoSettings>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isActive = (p: CaoPlayer) => !p.left;
const hasBluff = (s: CaoState, id: string) => Object.hasOwn(s.bluffs, id);
const hasVote = (s: CaoState, id: string) => Object.hasOwn(s.votes, id);

export function createCaoModule(data: CaoData): CaoModule {
	if (data.prompts.length === 0) throw new Error('Caô: nenhuma pergunta para sortear.');

	const promptsById = new Map<string, CaoPrompt>(data.prompts.map((p) => [p.id, p]));
	const categoriesById = new Map<string, CaoCategory>(data.categories.map((c) => [c.id, c]));

	function promptOf(s: CaoState): CaoPrompt {
		const item = promptsById.get(s.promptId);
		if (!item) throw new Error(`Caô: pergunta desconhecida "${s.promptId}".`);
		return item;
	}

	function allBluffed(s: CaoState): boolean {
		const active = s.players.filter(isActive);
		return active.length > 0 && active.every((p) => hasBluff(s, p.id));
	}

	function allVoted(s: CaoState): boolean {
		const active = s.players.filter(isActive);
		return active.length > 0 && active.every((p) => hasVote(s, p.id));
	}

	function withNewPrompt(s: CaoState, rng: Rng): CaoState {
		const drawn = drawPrompt(data.prompts, s.used, s.lastCategory, rng);
		return {
			...s,
			turn: s.turn + 1,
			promptId: drawn.prompt.id,
			shuffleSeed: randomInt(0x7fffffff, rng),
			bluffs: {},
			rejected: {},
			options: [],
			votes: {},
			result: null,
			used: drawn.used,
			lastCategory: drawn.lastCategory,
			restarted: drawn.restarted
		};
	}

	function reveal(s: CaoState): CaoState {
		const prompt = promptOf(s);
		const result = buildRoundResult(prompt, s.options, s.votes, s.players);
		const gained = new Map(result.gains.map((g) => [g.id, g.points]));
		const players = s.players.map((p) => {
			const delta = gained.get(p.id) ?? 0;
			return delta > 0 ? { ...p, score: p.score + delta } : p;
		});
		return {
			...s,
			phase: 'revealed',
			turn: s.turn + 1,
			players,
			rejected: {},
			result
		};
	}

	function openVoting(s: CaoState): CaoState {
		const prompt = promptOf(s);
		const options = buildVotingOptions(prompt.answer, s.bluffs, createSeededRng(s.shuffleSeed));
		// Sem nenhum caô enviado, não faz sentido votar numa opção só: mostra a verdade direto.
		if (options.length <= 1) {
			return reveal({ ...s, options, rejected: {}, votes: {} });
		}
		return {
			...s,
			phase: 'voting',
			turn: s.turn + 1,
			rejected: {},
			options,
			votes: {},
			result: null
		};
	}

	return {
		id: 'cao',
		minPlayers: MIN_PLAYERS,
		maxPlayers: MAX_PLAYERS,

		defaultSettings: () => ({ rounds: DEFAULT_ROUNDS }),

		parseSettings(raw) {
			if (raw === undefined) return { rounds: DEFAULT_ROUNDS };
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'rounds')) return null;
			return isRoundOption(raw.rounds) ? { rounds: raw.rounds } : null;
		},

		// O histórico de prompts fica só na sala (entre "Jogar de novo").
		parseCarry: () => null,

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'bluff':
					return typeof raw.text === 'string' ? { type: 'bluff', text: raw.text, turn } : null;
				case 'vote':
					return typeof raw.optionId === 'string' && raw.optionId !== ''
						? { type: 'vote', optionId: raw.optionId, turn }
						: null;
				case 'open-vote':
				case 'skip':
				case 'reveal':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			const initial: CaoState = {
				phase: 'writing',
				players: players.map((p) => ({
					id: p.id,
					name: p.name,
					score: 0,
					left: false
				})),
				round: 1,
				totalRounds: settings.rounds,
				turn: 0,
				promptId: '',
				shuffleSeed: 0,
				bluffs: {},
				rejected: {},
				options: [],
				votes: {},
				result: null,
				used: ctx.carry?.used ?? [],
				lastCategory: ctx.carry?.lastCategory ?? null,
				restarted: false
			};
			return withNewPrompt(initial, ctx.rng);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a tela já mudou');
			switch (action.type) {
				case 'bluff': {
					if (s.phase !== 'writing') return refuse('fora da hora de escrever');
					const player = s.players.find((p) => p.id === by.id);
					if (!player || player.left) return refuse('não está jogando');
					if (hasBluff(s, by.id)) return refuse('já enviou o caô');
					const text = formatBluff(action.text);
					if (!text) return refuse('escreva um caô');
					// Acertou a resposta certa: avisa só esse celular pelo estado, sem revelar pros outros.
					if (matchesTruth(text, promptOf(s))) {
						const prev = s.rejected[by.id]?.attempt ?? 0;
						return {
							ok: true,
							state: {
								...s,
								rejected: { ...s.rejected, [by.id]: { reason: 'truth', attempt: prev + 1 } }
							}
						};
					}
					const rejected = { ...s.rejected };
					delete rejected[by.id];
					const next: CaoState = {
						...s,
						rejected,
						bluffs: { ...s.bluffs, [by.id]: text }
					};
					return { ok: true, state: allBluffed(next) ? openVoting(next) : next };
				}
				case 'open-vote':
					if (!by.isHost || s.phase !== 'writing') return refuse('só o anfitrião, durante os caôs');
					return { ok: true, state: openVoting(s) };
				case 'skip':
					if (!by.isHost || s.phase !== 'writing') return refuse('só o anfitrião, durante os caôs');
					return { ok: true, state: withNewPrompt(s, ctx.rng) };
				case 'vote': {
					if (s.phase !== 'voting') return refuse('fora da votação');
					const player = s.players.find((p) => p.id === by.id);
					if (!player || player.left) return refuse('não está jogando');
					if (hasVote(s, by.id)) return refuse('já votou');
					const option = s.options.find((o) => o.id === action.optionId);
					if (!option) return refuse('opção inválida');
					if (option.authors.includes(by.id)) return refuse('não pode votar no próprio caô');
					const next: CaoState = {
						...s,
						votes: { ...s.votes, [by.id]: option.id }
					};
					return { ok: true, state: allVoted(next) ? reveal(next) : next };
				}
				case 'reveal':
					if (!by.isHost || s.phase !== 'voting') return refuse('só o anfitrião, durante a votação');
					return { ok: true, state: reveal(s) };
				case 'next': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					if (s.round >= s.totalRounds || s.players.filter(isActive).length < 2) {
						return { ok: true, state: { ...s, phase: 'end', turn: s.turn + 1, result: null } };
					}
					return {
						ok: true,
						state: withNewPrompt({ ...s, phase: 'writing', round: s.round + 1 }, ctx.rng)
					};
				}
			}
		},

		leave(s, playerId) {
			const player = s.players.find((p) => p.id === playerId);
			if (!player || player.left || s.phase === 'end') return s;
			const rejected = { ...s.rejected };
			delete rejected[playerId];
			const votes = { ...s.votes };
			delete votes[playerId];
			const bluffs = s.phase === 'writing' ? { ...s.bluffs } : s.bluffs;
			if (s.phase === 'writing') delete bluffs[playerId];
			const next: CaoState = {
				...s,
				bluffs,
				rejected,
				votes,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p))
			};
			if (next.players.filter(isActive).length < 2) {
				return { ...next, phase: 'end', turn: s.turn + 1, result: null };
			}
			if (next.phase === 'writing' && allBluffed(next)) return openVoting(next);
			if (next.phase === 'voting' && allVoted(next)) return reveal(next);
			return next;
		},

		finish: (s) => ({ ...s, phase: 'end', turn: s.turn + 1, result: null }),

		view(s, viewer) {
			const item = promptOf(s);
			const category = categoriesById.get(item.category);
			if (!category) throw new Error(`Caô: categoria desconhecida "${item.category}".`);
			const isPlayer = s.players.some((p) => p.id === viewer.id);
			const notice = isPlayer && s.phase === 'writing' ? s.rejected[viewer.id] : undefined;
			return {
				phase: s.phase,
				round: s.round,
				totalRounds: s.totalRounds,
				turn: s.turn,
				prompt: {
					id: item.id,
					text: item.prompt,
					categoryName: category.name,
					categoryTheme: category.theme
				},
				restarted: s.restarted,
				players: s.players.map((p) => ({
					...p,
					done: s.phase === 'writing' ? hasBluff(s, p.id) : s.phase === 'voting' ? hasVote(s, p.id) : false
				})),
				isPlayer,
				myBluff: isPlayer && s.phase === 'writing' && hasBluff(s, viewer.id) ? (s.bluffs[viewer.id] ?? null) : null,
				myNotice: notice?.reason ?? null,
				myAttempt: notice?.attempt ?? 0,
				// Em voting nunca saem isTruth nem autores; só `own` para bloquear voto no próprio caô.
				options:
					s.phase === 'voting'
						? s.options.map((o) => ({
								id: o.id,
								text: o.text,
								own: o.authors.includes(viewer.id)
							}))
						: [],
				myVote: isPlayer && s.phase === 'voting' && hasVote(s, viewer.id) ? (s.votes[viewer.id] ?? null) : null,
				result: s.phase === 'revealed' ? s.result : null
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => ({ used: s.used, lastCategory: s.lastCategory })
	};
}
