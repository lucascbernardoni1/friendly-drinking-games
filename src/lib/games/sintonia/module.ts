// Módulo do Sintonia para a sala do servidor. Recebe os espectros por parâmetro (quem importa o
// data.json é o servidor), então roda no Node para os testes.
import type { GameModule } from '#lib/sala/module.ts';
import { shuffle, type Rng } from '#lib/utils/random.ts';
import {
	DEFAULT_LAPS,
	MAX_LAPS,
	MAX_VALUE,
	MIN_LAPS,
	MIN_VALUE,
	buildRoundResult,
	clampGuess,
	cleanClue,
	drawSpectrum,
	randomTarget
} from './rules.ts';
import type {
	SintoniaAction,
	SintoniaCarry,
	SintoniaCategory,
	SintoniaData,
	SintoniaPlayer,
	SintoniaSettings,
	SintoniaSpectrum,
	SintoniaState,
	SintoniaView
} from './types.ts';

export type SintoniaModule = GameModule<
	SintoniaState,
	SintoniaAction,
	SintoniaView,
	SintoniaCarry,
	SintoniaSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isActive = (p: SintoniaPlayer) => !p.left;
const hasGuess = (s: SintoniaState, id: string) => Object.hasOwn(s.guesses, id);

export function createSintoniaModule(data: SintoniaData): SintoniaModule {
	if (data.spectra.length === 0) throw new Error('Sintonia: nenhum espectro para sortear.');

	const spectraById = new Map<string, SintoniaSpectrum>(data.spectra.map((s) => [s.id, s]));
	const categoriesById = new Map<string, SintoniaCategory>(data.categories.map((c) => [c.id, c]));

	function spectrumOf(s: SintoniaState): SintoniaSpectrum {
		const item = spectraById.get(s.spectrumId);
		if (!item) throw new Error(`Sintonia: espectro desconhecido "${s.spectrumId}".`);
		return item;
	}

	function activeGuessers(s: SintoniaState): SintoniaPlayer[] {
		return s.players.filter((p) => !p.left && p.id !== s.guideId);
	}

	function allGuessersSent(s: SintoniaState): boolean {
		const guessers = activeGuessers(s);
		return guessers.length > 0 && guessers.every((p) => hasGuess(s, p.id));
	}

	/** Sorteia um espectro novo e um alvo novo, zerando dica e chutes e subindo o `turn`. */
	function withNewSpectrum(s: SintoniaState, rng: Rng): SintoniaState {
		const drawn = drawSpectrum(data.spectra, s.used, s.lastCategory, rng);
		return {
			...s,
			turn: s.turn + 1,
			spectrumId: drawn.spectrum.id,
			target: randomTarget(rng),
			clue: null,
			guesses: {},
			result: null,
			used: drawn.used,
			lastCategory: drawn.lastCategory,
			restarted: drawn.restarted
		};
	}

	function reveal(s: SintoniaState): SintoniaState {
		const guide = s.players.find((p) => p.id === s.guideId);
		if (!guide) throw new Error(`Sintonia: guia desconhecida "${s.guideId}".`);
		const result = buildRoundResult(guide, activeGuessers(s), s.guesses, s.target);
		const gained = new Map<string, number>([[guide.id, result.guidePoints]]);
		for (const entry of result.entries) {
			gained.set(entry.id, entry.points);
		}
		const players = s.players.map((p) => {
			const delta = gained.get(p.id) ?? 0;
			return delta > 0 ? { ...p, score: p.score + delta } : p;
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
		id: 'sintonia',
		minPlayers: 2,
		maxPlayers: 12,

		defaultSettings: () => ({ laps: DEFAULT_LAPS }),

		parseSettings(raw) {
			if (raw === undefined) return { laps: DEFAULT_LAPS };
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'laps')) return null;
			const laps = raw.laps;
			if (!Number.isInteger(laps) || (laps as number) < MIN_LAPS || (laps as number) > MAX_LAPS) {
				return null;
			}
			return { laps: laps as number };
		},

		// O histórico de espectros fica só na sala (entre "Jogar de novo"), não vem do celular.
		parseCarry: () => null,

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isInteger(raw.turn)) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'clue':
					return typeof raw.text === 'string' ? { type: 'clue', text: raw.text, turn } : null;
				case 'guess':
					return typeof raw.value === 'number' &&
						Number.isFinite(raw.value) &&
						raw.value >= MIN_VALUE &&
						raw.value <= MAX_VALUE
						? { type: 'guess', value: raw.value, turn }
						: null;
				case 'skip':
				case 'reveal':
				case 'next':
					return { type: raw.type, turn };
				default:
					return null;
			}
		},

		start(players, settings, ctx) {
			if (players.length === 0) throw new Error('Sintonia: precisa de jogadores para começar.');
			const order = shuffle(
				players.map((p) => p.id),
				ctx.rng
			);
			const schedule: string[] = [];
			for (let lap = 0; lap < settings.laps; lap++) {
				schedule.push(...order);
			}
			const [guideId, ...queue] = schedule;
			const initial: SintoniaState = {
				phase: 'guessing',
				players: players.map((p) => ({
					id: p.id,
					name: p.name,
					score: 0,
					left: false
				})),
				laps: settings.laps,
				round: 1,
				totalRounds: schedule.length,
				turn: 0,
				guideId: guideId!,
				queue,
				spectrumId: '',
				target: 50,
				clue: null,
				guesses: {},
				result: null,
				used: ctx.carry?.used ?? [],
				lastCategory: ctx.carry?.lastCategory ?? null,
				restarted: false
			};
			return withNewSpectrum(initial, ctx.rng);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a rodada já mudou');
			switch (action.type) {
				case 'clue': {
					if (s.phase !== 'guessing') return refuse('fora da hora da dica');
					if (by.id !== s.guideId) return refuse('só a guia dá a dica');
					if (s.clue !== null) return refuse('a dica já foi');
					const clue = cleanClue(action.text);
					if (clue === '') return refuse('escreva a dica');
					return { ok: true, state: { ...s, clue } };
				}
				case 'guess': {
					if (s.phase !== 'guessing') return refuse('fora da hora de chutar');
					if (s.clue === null) return refuse('a dica ainda não chegou');
					const player = s.players.find((p) => p.id === by.id);
					if (!player || player.left || player.id === s.guideId) return refuse('não está chutando');
					if (hasGuess(s, by.id)) return refuse('já chutou');
					const next: SintoniaState = {
						...s,
						guesses: { ...s.guesses, [by.id]: clampGuess(action.value) }
					};
					return { ok: true, state: allGuessersSent(next) ? reveal(next) : next };
				}
				case 'skip': {
					if (s.phase !== 'guessing') return refuse('fora da hora de trocar');
					if (by.id !== s.guideId) return refuse('só a guia pode trocar');
					if (s.clue !== null) return refuse('a dica já foi');
					return { ok: true, state: withNewSpectrum(s, ctx.rng) };
				}
				case 'reveal':
					if (!by.isHost || s.phase !== 'guessing') return refuse('só o anfitrião, durante a rodada');
					return { ok: true, state: reveal(s) };
				case 'next': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, depois de revelar');
					const [nextGuide, ...rest] = s.queue;
					if (!nextGuide || s.players.filter(isActive).length < 2) {
						return { ok: true, state: { ...s, phase: 'end', turn: s.turn + 1, result: null } };
					}
					return {
						ok: true,
						state: withNewSpectrum(
							{
								...s,
								phase: 'guessing',
								round: s.round + 1,
								guideId: nextGuide,
								queue: rest
							},
							ctx.rng
						)
					};
				}
			}
		},

		leave(s, playerId) {
			const player = s.players.find((p) => p.id === playerId);
			if (!player || player.left || s.phase === 'end') return s;
			const guesses = { ...s.guesses };
			delete guesses[playerId];
			const queue = s.queue.filter((id) => id !== playerId);
			const next: SintoniaState = {
				...s,
				guesses,
				queue,
				totalRounds: s.round + queue.length,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p))
			};
			if (next.players.filter(isActive).length < 2) {
				return { ...next, phase: 'end', turn: s.turn + 1, result: null };
			}
			if (next.phase === 'guessing' && (playerId === next.guideId || allGuessersSent(next))) {
				return reveal(next);
			}
			return next;
		},

		finish: (s) => ({ ...s, phase: 'end', turn: s.turn + 1, result: null }),

		view(s, viewer) {
			const item = spectrumOf(s);
			const category = categoriesById.get(item.category);
			if (!category) throw new Error(`Sintonia: categoria desconhecida "${item.category}".`);
			const isPlayer = s.players.some((p) => p.id === viewer.id);
			const isGuide = isPlayer && viewer.id === s.guideId;
			const revealTarget = s.phase !== 'guessing' || isGuide;
			return {
				phase: s.phase,
				round: s.round,
				totalRounds: s.totalRounds,
				turn: s.turn,
				guideId: s.guideId,
				spectrum: {
					id: item.id,
					left: item.left,
					right: item.right,
					categoryName: category.name,
					categoryTheme: category.theme
				},
				restarted: s.restarted,
				players: s.players.map((p) => ({ ...p, sent: hasGuess(s, p.id) })),
				isPlayer,
				isGuide,
				// Em guessing só a guia recebe o alvo; os outros recebem null.
				target: revealTarget ? s.target : null,
				clue: s.phase === 'end' ? null : s.clue,
				myGuess: isPlayer && !isGuide && hasGuess(s, viewer.id) ? (s.guesses[viewer.id] ?? null) : null,
				canSkip: s.phase === 'guessing' && isGuide && s.clue === null,
				result: s.phase === 'revealed' ? s.result : null
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => ({ used: s.used, lastCategory: s.lastCategory })
	};
}
