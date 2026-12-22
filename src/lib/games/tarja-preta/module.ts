// Módulo do Tarja preta para a sala do servidor. Recebe os itens por parâmetro (quem importa o
// data.json é o servidor), então roda no Node para os testes. O tempo da censura é conferido aqui,
// enquanto os celulares calculam o prazo pela hora do servidor e avisam quando ele passa (timeline.ts).
import { drawQuestion, emptyHistory, type SePassouHistory } from '#lib/games/se-passou/draw.ts';
import type { GameModule } from '#lib/sala/module.ts';
import { shuffle, type Rng } from '#lib/utils/random.ts';
import { cleanGuess, matchesTarjaAnswer, MAX_RAW_GUESS_LENGTH } from './match.ts';
import {
	buildCascadeQueue,
	buildDossierTokens,
	DEFAULT_LAPS,
	DEFAULT_SECONDS,
	LAP_OPTIONS,
	MAX_CLUE_WORDS,
	MAX_PLAYERS,
	MIN_PLAYERS,
	normalizeHidden,
	rankSubmissions,
	roundPoints,
	SECONDS_OPTIONS,
	tokenizeClue
} from './rules.ts';
import { CLOSE_GRACE_MS, deadlineOf, HOST_AWAY_MS } from './timeline.ts';
import type {
	TarjaActiveDossierView,
	TarjaAttempt,
	TarjaAttemptView,
	TarjaGalleryEntryView,
	TarjaPretaAction,
	TarjaPretaData,
	TarjaPretaItem,
	TarjaPretaPlayer,
	TarjaPretaSettings,
	TarjaPretaState,
	TarjaPretaView,
	TarjaStage
} from './types.ts';

export type TarjaPretaModule = GameModule<
	TarjaPretaState,
	TarjaPretaAction,
	TarjaPretaView,
	SePassouHistory,
	TarjaPretaSettings
>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isOption = (value: unknown, options: readonly number[]): value is number =>
	typeof value === 'number' && options.includes(value);

const isStage = (value: unknown): value is TarjaStage => value === 0 || value === 1;

const activePlayers = (s: TarjaPretaState): TarjaPretaPlayer[] => s.players.filter((p) => !p.left);
const activeCensors = (s: TarjaPretaState): TarjaPretaPlayer[] =>
	s.players.filter((p) => !p.left && p.id !== s.detectiveId);
const isActive = (s: TarjaPretaState, id: string): boolean => activePlayers(s).some((p) => p.id === id);
const submissionOf = (s: TarjaPretaState, id: string) => s.submissions.find((sub) => sub.id === id);

function allCensorsSent(s: TarjaPretaState): boolean {
	const censors = activeCensors(s);
	return censors.length > 0 && censors.every((p) => submissionOf(s, p.id) !== undefined);
}

/** Soma os pontos da rodada revelada sobre o placar acumulado. */
function withRoundPoints(s: TarjaPretaState): TarjaPretaPlayer[] {
	if (s.phase !== 'revealed' || s.aborted !== null) return s.players;
	const { deltas } = roundPoints(s.attempts, s.detectiveId);
	return s.players.map((p) => {
		const delta = Object.hasOwn(deltas, p.id) ? deltas[p.id]! : 0;
		return delta !== 0 ? { ...p, score: p.score + delta } : p;
	});
}

function reveal(s: TarjaPretaState, now: number, aborted: TarjaPretaState['aborted'] = null): TarjaPretaState {
	return {
		...s,
		phase: 'revealed',
		turn: s.turn + 1,
		revealedAt: now,
		aborted
	};
}

/** Encerra a partida. Pontos da rodada já revelada entram; rodada aberta não conta. */
function end(s: TarjaPretaState): TarjaPretaState {
	return {
		...s,
		phase: 'end',
		turn: s.turn + 1,
		players: withRoundPoints(s),
		submissions: [],
		cascade: [],
		attempts: [],
		revealedAt: null,
		aborted: null
	};
}

/** Fecha a fase de censura: ordena o leilão reverso e entra em `guessing` (ou `revealed` se ninguém enviou). */
function closeCensoring(s: TarjaPretaState, now: number): TarjaPretaState {
	const cascade = buildCascadeQueue(s.submissions);
	if (cascade.length === 0) {
		return reveal({ ...s, cascade: [] }, now, 'no-submissions');
	}
	return {
		...s,
		phase: 'guessing',
		turn: s.turn + 1,
		cascade,
		stage: 0,
		attempts: [],
		aborted: null
	};
}

export function createTarjaPretaModule(data: TarjaPretaData): TarjaPretaModule {
	if (data.items.length === 0) throw new Error('Tarja preta: nenhum item para sortear.');

	const items = new Map(data.items.map((item) => [item.id, item]));
	const categories = new Map(data.categories.map((cat) => [cat.id, cat]));

	function itemOf(s: TarjaPretaState): TarjaPretaItem {
		const item = items.get(s.itemId);
		if (!item) throw new Error(`Tarja preta: item desconhecido "${s.itemId}".`);
		return item;
	}

	function withNewItem(s: TarjaPretaState, { rng, now }: { rng: Rng; now: number }): TarjaPretaState {
		const drawn = drawQuestion(data.items, s.history, rng);
		return {
			...s,
			phase: 'censoring',
			turn: s.turn + 1,
			itemId: drawn.question.id,
			openedAt: now,
			revealedAt: null,
			submissions: [],
			cascade: [],
			stage: 0,
			attempts: [],
			aborted: null,
			history: drawn.history,
			restarted: drawn.restarted
		};
	}

	function applyGuessOutcome(s: TarjaPretaState, attempt: TarjaAttempt, now: number): TarjaPretaState {
		const attempts = [...s.attempts, attempt];
		const nextStage = (s.stage + 1) as TarjaStage;
		if (attempt.correct || nextStage >= s.cascade.length) {
			return reveal({ ...s, attempts }, now, null);
		}
		return {
			...s,
			stage: nextStage,
			attempts
		};
	}

	return {
		id: 'tarja-preta',
		minPlayers: MIN_PLAYERS,
		maxPlayers: MAX_PLAYERS,

		defaultSettings: () => ({ laps: DEFAULT_LAPS, seconds: DEFAULT_SECONDS }),

		parseSettings(raw) {
			if (raw === undefined) return { laps: DEFAULT_LAPS, seconds: DEFAULT_SECONDS };
			if (!isRecord(raw) || Object.keys(raw).some((k) => k !== 'laps' && k !== 'seconds')) return null;
			const { laps, seconds } = raw;
			if (!isOption(laps, LAP_OPTIONS) || !isOption(seconds, SECONDS_OPTIONS)) return null;
			return { laps, seconds };
		},

		parseCarry(raw) {
			if (!isRecord(raw) || !Array.isArray(raw.used) || !Array.isArray(raw.cycle)) return null;
			if (raw.used.length > items.size * 4 || raw.cycle.length > categories.size * 4) return null;
			const used: string[] = [];
			const seenUsed = new Set<string>();
			for (const id of raw.used) {
				if (typeof id === 'string' && items.has(id) && !seenUsed.has(id)) {
					seenUsed.add(id);
					used.push(id);
				}
			}
			const cycle: string[] = [];
			const seenCycle = new Set<string>();
			for (const id of raw.cycle) {
				if (typeof id === 'string' && categories.has(id) && !seenCycle.has(id)) {
					seenCycle.add(id);
					cycle.push(id);
				}
			}
			return { used, cycle };
		},

		parseAction(raw) {
			if (!isRecord(raw) || !Number.isSafeInteger(raw.turn) || (raw.turn as number) < 0) return null;
			const turn = raw.turn as number;
			switch (raw.type) {
				case 'censor': {
					if (!Array.isArray(raw.hidden) || typeof raw.auto !== 'boolean') return null;
					if (raw.hidden.length === 0 || raw.hidden.length > MAX_CLUE_WORDS) return null;
					const hidden: number[] = [];
					for (const idx of raw.hidden) {
						if (!Number.isSafeInteger(idx) || (idx as number) < 0 || (idx as number) >= MAX_CLUE_WORDS) {
							return null;
						}
						hidden.push(idx as number);
					}
					return { type: 'censor', hidden, auto: raw.auto, turn };
				}
				case 'guess':
					return typeof raw.text === 'string' &&
						raw.text.length <= MAX_RAW_GUESS_LENGTH &&
						isStage(raw.stage)
						? { type: 'guess', text: raw.text, stage: raw.stage, turn }
						: null;
				case 'giveUp':
					return isStage(raw.stage) ? { type: 'giveUp', stage: raw.stage, turn } : null;
				case 'judge':
					return isStage(raw.stage) && typeof raw.correct === 'boolean'
						? { type: 'judge', stage: raw.stage, correct: raw.correct, turn }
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
			if (players.length < MIN_PLAYERS) {
				throw new Error('Tarja preta: precisa de pelo menos 3 jogadores para começar.');
			}
			const order = shuffle(
				players.map((p) => p.id),
				ctx.rng
			);
			const schedule: string[] = [];
			for (let lap = 0; lap < settings.laps; lap++) {
				schedule.push(...order);
			}
			const [detectiveId, ...queue] = schedule;
			const initial: TarjaPretaState = {
				phase: 'censoring',
				players: players.map((p) => ({ id: p.id, name: p.name, score: 0, left: false })),
				laps: settings.laps,
				round: 1,
				totalRounds: schedule.length,
				censorMs: settings.seconds * 1000,
				turn: 0,
				detectiveId: detectiveId!,
				queue,
				itemId: '',
				startedAt: ctx.now,
				openedAt: ctx.now,
				revealedAt: null,
				submissions: [],
				cascade: [],
				stage: 0,
				attempts: [],
				aborted: null,
				history: ctx.carry ?? emptyHistory(),
				restarted: false
			};
			return withNewItem(initial, ctx);
		},

		act(s, by, action, ctx) {
			const refuse = (reason: string) => ({ ok: false as const, reason });
			if (action.turn !== s.turn) return refuse('a rodada já mudou');
			if (!isActive(s, by.id)) return refuse('não está jogando');

			const item = itemOf(s);
			const words = tokenizeClue(item.clue);
			const deadline = deadlineOf(s);

			switch (action.type) {
				case 'censor': {
					if (s.phase !== 'censoring') return refuse('fora da hora de censurar');
					if (by.id === s.detectiveId) return refuse('o Detetive não censura');
					if (submissionOf(s, by.id)) return refuse('já travou as tarjas');
					if (ctx.now > deadline + CLOSE_GRACE_MS) return refuse('o tempo acabou');

					const normalized = normalizeHidden(action.hidden, words.length);
					if (!normalized) return refuse('tarjas inválidas');

					const auto = action.auto || ctx.now > deadline;
					const submission = {
						id: by.id,
						hidden: normalized,
						visibleCount: words.length - normalized.length,
						auto
					};
					const next: TarjaPretaState = {
						...s,
						submissions: [...s.submissions, submission]
					};
					return { ok: true, state: allCensorsSent(next) ? closeCensoring(next, ctx.now) : next };
				}

				case 'close': {
					if (s.phase === 'revealed' && s.revealedAt === null) {
						return { ok: true, state: { ...s, revealedAt: ctx.now } };
					}
					if (s.phase !== 'censoring') return refuse('a censura já fechou');
					if (!allCensorsSent(s) && ctx.now < deadline + CLOSE_GRACE_MS) return refuse('ainda dá tempo');
					return { ok: true, state: closeCensoring(s, ctx.now) };
				}

				case 'guess': {
					if (s.phase !== 'guessing') return refuse('fora da hora do palpite');
					if (by.id !== s.detectiveId) return refuse('só o Detetive chuta');
					if (action.stage !== s.stage) return refuse('tentativa desatualizada');
					const active = s.cascade[s.stage];
					if (!active) return refuse('nenhum dossiê ativo');
					const text = cleanGuess(action.text);
					if (text === '') return refuse('palpite vazio');

					const matched = matchesTarjaAnswer(text, item);
					const attempt: TarjaAttempt = {
						stage: s.stage,
						censorId: active.id,
						hidden: active.hidden,
						visibleCount: active.visibleCount,
						guess: text,
						matched,
						correct: matched
					};
					return { ok: true, state: applyGuessOutcome(s, attempt, ctx.now) };
				}

				case 'giveUp': {
					if (s.phase !== 'guessing') return refuse('fora da hora de passar');
					if (by.id !== s.detectiveId) return refuse('só o Detetive pode passar');
					if (action.stage !== s.stage) return refuse('tentativa desatualizada');
					const active = s.cascade[s.stage];
					if (!active) return refuse('nenhum dossiê ativo');

					const attempt: TarjaAttempt = {
						stage: s.stage,
						censorId: active.id,
						hidden: active.hidden,
						visibleCount: active.visibleCount,
						guess: null,
						matched: false,
						correct: false
					};
					return { ok: true, state: applyGuessOutcome(s, attempt, ctx.now) };
				}

				case 'judge': {
					if (!by.isHost || s.phase !== 'revealed') return refuse('só o anfitrião, na revelação');
					const target = s.attempts.find((a) => a.stage === action.stage);
					if (!target) return refuse('tentativa inexistente');
					if (target.guess === null) return refuse('não há palpite para aceitar');
					if (action.stage === 1 && s.attempts.some((a) => a.stage === 0 && a.correct)) {
						return refuse('a 1ª tentativa já valeu');
					}
					return {
						ok: true,
						state: {
							...s,
							attempts: s.attempts.map((a) =>
								a.stage === action.stage ? { ...a, correct: action.correct } : a
							)
						}
					};
				}

				case 'skip': {
					if (!by.isHost) return refuse('só o anfitrião pode pular');
					if (s.phase !== 'censoring' && s.phase !== 'guessing') return refuse('fora da rodada');
					return { ok: true, state: withNewItem(s, ctx) };
				}

				case 'next': {
					if (s.phase !== 'revealed') return refuse('ainda não revelou');
					// O módulo não sabe quem está conectado: após a espera (com carimbo real), qualquer ativo avança.
					if (!by.isHost && (s.revealedAt === null || ctx.now < s.revealedAt + HOST_AWAY_MS)) {
						return refuse('só o anfitrião passa');
					}
					const [nextDetective, ...rest] = s.queue;
					if (!nextDetective || activePlayers(s).length < MIN_PLAYERS) {
						return { ok: true, state: end(s) };
					}
					return {
						ok: true,
						state: withNewItem(
							{
								...s,
								players: withRoundPoints(s),
								round: s.round + 1,
								detectiveId: nextDetective,
								queue: rest
							},
							ctx
						)
					};
				}
			}
		},

		// Sem a hora aqui: se sair um censor e os restantes já enviaram, ou se o Detetive sair
		// (`revealedAt: null`), os celulares mandam `close` para carimbar com a hora do servidor.
		leave(s, playerId) {
			if (s.phase === 'end' || !isActive(s, playerId)) return s;
			const queue = s.queue.filter((id) => id !== playerId);
			const next: TarjaPretaState = {
				...s,
				queue,
				totalRounds: s.round + queue.length,
				players: s.players.map((p) => (p.id === playerId ? { ...p, left: true } : p)),
				submissions: s.phase === 'censoring' ? s.submissions.filter((sub) => sub.id !== playerId) : s.submissions
			};
			if (activePlayers(next).length < MIN_PLAYERS) {
				return end(next);
			}
			// Se o Detetive sair no meio da censura ou do palpite, a rodada fecha cancelada com a resposta revelada.
			if (playerId === s.detectiveId && (s.phase === 'censoring' || s.phase === 'guessing')) {
				return {
					...next,
					phase: 'revealed',
					turn: s.turn + 1,
					cascade: [],
					attempts: [],
					revealedAt: null,
					aborted: 'detective-left'
				};
			}
			return next;
		},

		finish: end,

		view(s, viewer) {
			const item = itemOf(s);
			const category = categories.get(item.category);
			if (!category) throw new Error(`Tarja preta: categoria desconhecida "${item.category}".`);
			const words = tokenizeClue(item.clue);

			const self = s.players.find((p) => p.id === viewer.id);
			const isPlayer = self !== undefined;
			const isActivePlayer = self !== undefined && !self.left;
			const isDetective = isActivePlayer && self.id === s.detectiveId;
			const isActiveCensor = isActivePlayer && self.id !== s.detectiveId;
			const revealed = s.phase === 'revealed';
			const canSeeSecret = revealed || (isActiveCensor && (s.phase === 'censoring' || s.phase === 'guessing'));

			const nameOf = (id: string) => s.players.find((p) => p.id === id)?.name ?? '';
			const scoredPlayers = withRoundPoints(s);
			const { deltas, outcomes } =
				revealed && s.aborted === null ? roundPoints(s.attempts, s.detectiveId) : { deltas: {}, outcomes: [] };

			let activeDossier: TarjaActiveDossierView | null = null;
			if (s.phase === 'guessing') {
				const active = s.cascade[s.stage];
				if (active) {
					activeDossier = {
						stage: s.stage,
						censorId: active.id,
						censorName: nameOf(active.id),
						visibleCount: active.visibleCount,
						totalWords: words.length,
						// Detetive, espectadores e quem saiu nunca recebem as palavras censuradas no payload.
						tokens: buildDossierTokens(words, active.hidden, canSeeSecret),
						hasSecondChance: s.stage === 0 && s.cascade.length > 1
					};
				}
			}

			const attempts: TarjaAttemptView[] = s.attempts.map((attempt, index) => {
				const outcome = outcomes[index];
				return {
					stage: attempt.stage,
					censorId: attempt.censorId,
					censorName: nameOf(attempt.censorId),
					visibleCount: attempt.visibleCount,
					tokens: buildDossierTokens(words, attempt.hidden, canSeeSecret),
					guess: attempt.guess,
					matched: attempt.matched,
					correct: attempt.correct,
					byTable: attempt.matched !== attempt.correct,
					superseded: outcome?.superseded ?? false,
					censorDelta: outcome?.censorDelta ?? 0,
					detectiveDelta: outcome?.detectiveDelta ?? 0
				};
			});

			let gallery: TarjaGalleryEntryView[] | null = null;
			if (revealed) {
				const ranked = rankSubmissions(s.submissions);
				gallery = ranked.map((sub, index) => {
					const played = s.attempts.find((a) => a.censorId === sub.id);
					return {
						censorId: sub.id,
						censorName: nameOf(sub.id),
						visibleCount: sub.visibleCount,
						auto: sub.auto,
						rank: index + 1,
						selectedStage: played ? played.stage : null,
						tokens: buildDossierTokens(words, sub.hidden, true)
					};
				});
			}

			const mySub = isActiveCensor ? submissionOf(s, viewer.id) : undefined;

			return {
				phase: s.phase,
				round: s.round,
				totalRounds: s.totalRounds,
				turn: s.turn,
				startedAt: s.startedAt,
				openedAt: s.openedAt,
				censorMs: s.censorMs,
				revealedAt: s.revealedAt,
				detectiveId: s.detectiveId,
				detectiveName: nameOf(s.detectiveId),
				categoryName: category.name,
				categoryColor: category.color,
				restarted: s.restarted,
				players: scoredPlayers.map((p) => ({
					...p,
					isDetective: p.id === s.detectiveId,
					sent: submissionOf(s, p.id) !== undefined
				})),
				me: isPlayer ? viewer.id : null,
				isDetective,
				answer: canSeeSecret ? item.answer : null,
				note: revealed ? (item.note ?? null) : null,
				clueWords: s.phase === 'censoring' ? (isActiveCensor ? words : null) : revealed ? words : null,
				myHidden: s.phase === 'censoring' && mySub ? mySub.hidden : null,
				activeDossier,
				attempts,
				roundDeltas: revealed ? deltas : null,
				gallery,
				aborted: s.aborted,
				...(viewer.isHost && (s.phase === 'revealed' || s.phase === 'end') && { history: s.history })
			};
		},

		isOver: (s) => s.phase === 'end',

		carry: (s) => s.history
	};
}
