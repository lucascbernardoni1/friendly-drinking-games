// Módulo do Impostor para a sala do servidor (cada um no seu celular). Recebe os pares por parâmetro
// (quem importa o data.json é o servidor), então roda no Node para os testes.
// Cada rodada é uma partida da sala: o carry leva rodada, turn e pares usados para a próxima.
import type { GameModule } from '#lib/sala/module.ts';
import type { Rng } from '#lib/utils/random.ts';
import { MIN_RECEIVERS, cleanCustomPair, dealRound, drawPair, orientPair } from './deal.ts';
import type {
	ImpostorData,
	ImpostorSalaAction,
	ImpostorSalaCarry,
	ImpostorSalaSettings,
	ImpostorSalaState,
	ImpostorSalaView
} from './types.ts';

export type ImpostorModule = GameModule<
	ImpostorSalaState,
	ImpostorSalaAction,
	ImpostorSalaView,
	ImpostorSalaCarry,
	ImpostorSalaSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isStringOrNull = (value: unknown): value is string | null => value === null || typeof value === 'string';

export function createImpostorModule(data: ImpostorData): ImpostorModule {
	if (data.pairs.length === 0) throw new Error('Impostor: nenhum par para sortear.');

	/** Quem recebe palavra e ainda está na rodada, na ordem de entrada. */
	function receivers(s: ImpostorSalaState): string[] {
		return s.players.filter((p) => !p.left && p.id !== s.outId).map((p) => p.id);
	}

	const inRound = (s: ImpostorSalaState, id: string) => receivers(s).includes(id);

	/** Todos os que recebem palavra e continuam na rodada já votaram. */
	function allVoted(s: ImpostorSalaState): boolean {
		const ids = receivers(s);
		return ids.length > 0 && ids.every((id) => Object.hasOwn(s.votes, id));
	}

	const revealed = (s: ImpostorSalaState): ImpostorSalaState => ({ ...s, phase: 'reveal', turn: s.turn + 1 });
	const cancelled = (s: ImpostorSalaState): ImpostorSalaState => ({ ...s, phase: 'cancelled', turn: s.turn + 1 });

	/** Sorteia o próximo par, já orientado, e marca como usado. Se o impostor sabe, fica só a palavra da galera. */
	function withPair(s: ImpostorSalaState, rng: Rng): ImpostorSalaState {
		const drawn = drawPair(data.pairs, s.used, rng);
		const pair = orientPair(drawn.pair, rng);
		return { ...s, pair: s.impostorKnows ? { ...pair, fake: null } : pair, used: drawn.used };
	}

	return {
		id: 'impostor',
		minPlayers: 3,
		maxPlayers: 12,

		defaultSettings: () => ({ outId: null, impostorKnows: false }),

		parseSettings(raw) {
			if (raw === undefined) return { outId: null, impostorKnows: false };
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'outId' && k !== 'impostorKnows')) return null;
			const outId = raw.outId ?? null;
			const impostorKnows = raw.impostorKnows ?? false;
			return isStringOrNull(outId) && typeof impostorKnows === 'boolean' ? { outId, impostorKnows } : null;
		},

		// O Impostor não recebe carry do celular: o que passa entre rodadas fica no servidor.
		parseCarry: () => null,

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'draw':
				case 'cancel':
				case 'open-vote':
				case 'reveal':
					return { type: raw.type, turn };
				case 'vote':
					return typeof raw.target === 'string' ? { type: 'vote', turn, target: raw.target } : null;
				case 'deal': {
					if (!isStringOrNull(raw.impostor)) return null;
					const custom = raw.custom;
					if (custom === null) return { type: 'deal', turn, custom: null, impostor: raw.impostor };
					if (!isRecord(custom) || typeof custom.real !== 'string' || !isStringOrNull(custom.fake)) {
						return null;
					}
					return { type: 'deal', turn, custom: { real: custom.real, fake: custom.fake }, impostor: raw.impostor };
				}
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			// Alguém de fora só com gente bastante: quem fica de fora + 3 recebendo palavra.
			const outId =
				settings.outId !== null &&
				players.length > MIN_RECEIVERS &&
				players.some((p) => p.id === settings.outId)
					? settings.outId
					: null;
			const base: ImpostorSalaState = {
				phase: outId ? 'choosing' : 'talking',
				round: (ctx.carry?.round ?? 0) + 1,
				turn: (ctx.carry?.turn ?? 0) + 1,
				players: players.map((p) => ({ id: p.id, name: p.name, left: false })),
				outId,
				impostorKnows: settings.impostorKnows,
				pair: null,
				impostorId: null,
				starterId: null,
				votes: {},
				used: ctx.carry?.used ?? []
			};
			const s = withPair(base, ctx.rng);
			if (outId) return s;
			const pair = s.pair as NonNullable<ImpostorSalaState['pair']>;
			const deal = dealRound({ players: receivers(s), real: pair.real, fake: pair.fake }, ctx.rng);
			return { ...s, impostorId: deal.impostor, starterId: deal.starter };
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a tela já mudou');
			switch (action.type) {
				case 'draw':
					if (s.phase !== 'choosing' || by.id !== s.outId) return refuse('só quem está de fora, escolhendo');
					return { ok: true, state: { ...withPair(s, ctx.rng), turn: s.turn + 1 } };
				case 'deal': {
					if (s.phase !== 'choosing' || by.id !== s.outId || !s.pair) {
						return refuse('só quem está de fora, escolhendo');
					}
					const pair = action.custom ? cleanCustomPair(action.custom.real, action.custom.fake) : s.pair;
					// Com o impostor sabendo, uma palavra só; sem isso, sempre duas.
					if (!pair || (pair.fake === null) !== s.impostorKnows) return refuse('par inválido');
					const players = receivers(s);
					if (players.length < MIN_RECEIVERS) return refuse('pouca gente recebendo palavra');
					if (action.impostor !== null && !players.includes(action.impostor)) return refuse('impostor fora da rodada');
					const deal = dealRound(
						{ players, real: pair.real, fake: pair.fake, impostor: action.impostor ?? undefined },
						ctx.rng
					);
					return {
						ok: true,
						state: { ...s, phase: 'talking', turn: s.turn + 1, pair, impostorId: deal.impostor, starterId: deal.starter }
					};
				}
				case 'cancel':
					if (s.phase !== 'choosing' || (by.id !== s.outId && !by.isHost)) {
						return refuse('só quem está de fora ou o anfitrião, escolhendo');
					}
					return { ok: true, state: cancelled(s) };
				case 'open-vote':
					if (!by.isHost || s.phase !== 'talking') return refuse('só o anfitrião, na conversa');
					return { ok: true, state: { ...s, phase: 'voting', turn: s.turn + 1 } };
				case 'vote': {
					if (s.phase !== 'voting') return refuse('fora da votação');
					if (!inRound(s, by.id) || !inRound(s, action.target)) return refuse('fora da rodada');
					const next = { ...s, votes: { ...s.votes, [by.id]: action.target } };
					return { ok: true, state: allVoted(next) ? revealed(next) : next };
				}
				case 'reveal':
					if (!by.isHost || s.phase !== 'voting') return refuse('só o anfitrião, na votação');
					return { ok: true, state: revealed(s) };
			}
		},

		leave(s, playerId) {
			if (!s.players.some((p) => p.id === playerId && !p.left)) return s;
			const votes = { ...s.votes };
			delete votes[playerId];
			const next: ImpostorSalaState = {
				...s,
				votes,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p))
			};
			if (next.phase === 'choosing') {
				const stuck = playerId === next.outId || receivers(next).length < MIN_RECEIVERS;
				return stuck ? cancelled(next) : next;
			}
			if (next.phase !== 'talking' && next.phase !== 'voting') return next;
			// Sem o impostor não há o que adivinhar; com menos de 3, não há jogo.
			if (playerId === next.impostorId || receivers(next).length < MIN_RECEIVERS) return revealed(next);
			if (next.phase === 'voting' && allVoted(next)) return revealed(next);
			return next;
		},

		finish(s) {
			if (s.phase === 'choosing') return cancelled(s);
			if (s.phase === 'talking' || s.phase === 'voting') return revealed(s);
			return s;
		},

		view(s, viewer) {
			const me = s.players.find((p) => p.id === viewer.id);
			const role = !me ? 'watching' : me.id === s.outId ? 'out' : 'player';
			const revealed = s.phase === 'reveal';
			const sees = role === 'out' || revealed;
			const dealt = s.pair !== null && s.impostorId !== null;
			return {
				phase: s.phase,
				round: s.round,
				turn: s.turn,
				players: s.players.map((p) => ({ ...p, out: p.id === s.outId, voted: Object.hasOwn(s.votes, p.id) })),
				role,
				impostorKnows: s.impostorKnows,
				isImpostor: s.impostorKnows && role === 'player' && viewer.id === s.impostorId,
				starterId: s.starterId,
				myWord: role === 'player' && dealt && s.pair ? (viewer.id === s.impostorId ? s.pair.fake : s.pair.real) : null,
				myVote: s.votes[viewer.id] ?? null,
				pair: sees ? s.pair : null,
				impostorId: sees ? s.impostorId : null,
				votes: revealed ? s.votes : null
			};
		},

		isOver: (s) => s.phase === 'reveal' || s.phase === 'cancelled',

		// Rodada cancelada não conta no número da rodada.
		carry: (s) => ({ round: s.phase === 'cancelled' ? s.round - 1 : s.round, turn: s.turn, used: s.used })
	};
}
