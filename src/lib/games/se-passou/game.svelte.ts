import type { Rng } from '#lib/utils/random.ts';
import { drawQuestion, emptyHistory, type SePassouHistory } from './draw.ts';
import { sePassouData } from './logic.ts';
import { STARTING_LIVES } from './rules.ts';
import {
	HISTORY_KEY,
	MATCH_KEY,
	parseHistory,
	parseMatch,
	readItem,
	removeItem,
	serializeHistory,
	serializeMatch,
	writeItem,
	type StorageGetter
} from './storage.ts';
import type {
	SePassouCategory,
	SePassouData,
	SePassouPhase,
	SePassouPlayer,
	SePassouQuestion
} from './types.ts';

export interface SePassouGameOptions {
	data?: SePassouData;
	/** Onde fica o histórico de perguntas (localStorage). Sem ele, nada é salvo. */
	local?: StorageGetter;
	/** Onde fica a partida em andamento (sessionStorage). Sem ele, nada é salvo. */
	session?: StorageGetter;
	rng?: Rng;
}

/**
 * Estado de uma partida de Se passou. Uma instância por página; os campos são
 * reativos (runes), então a UI só lê propriedades e chama métodos.
 *
 * O app não sabe quem é o host (é só quem está com o celular) nem os palpites:
 * ele mostra a pergunta, revela a resposta e registra quem perdeu a vida.
 *
 * O histórico de perguntas fica no localStorage (não repete entre partidas, reloads e
 * dias) e a partida no sessionStorage (reload na mesma aba volta onde estava). Os dois
 * só são lidos em `load()`, que a página chama no cliente.
 */
export class SePassouGame {
	phase = $state<SePassouPhase>('setup');
	players = $state<SePassouPlayer[]>([]);
	round = $state(0);
	// Raw: pergunta é dado imutável; sem proxy, a comparação por referência funciona.
	question = $state.raw<SePassouQuestion | undefined>();
	/** Quem vai perder a vida nesta rodada (escolhido depois de revelar, antes de confirmar). */
	selected = $state<string | null>(null);
	/** true depois de `load()`: a página só desenha o palco a partir daí. */
	loaded = $state(false);
	/** A pergunta na tela veio de um recomeço do histórico (acabaram as perguntas novas). */
	restarted = $state(false);

	#lastLoserName = $state<string | null>(null);
	/** Quem perdeu vida na última confirmação (para a tela de resultado). */
	lastLoser = $derived(this.players.find((p) => p.name === this.#lastLoserName));
	alive = $derived(this.players.filter((p) => p.lives > 0));
	/** Sobrou no máximo uma pessoa viva: a partida acaba no próximo `next()`. */
	isOver = $derived(this.alive.length <= 1);

	#history = $state.raw<SePassouHistory>(emptyHistory());
	/** Quantas perguntas já saíram no histórico salvo. */
	usedCount = $derived(this.#history.used.length);

	readonly #data: SePassouData;
	readonly #categories: ReadonlyMap<string, SePassouCategory>;
	readonly #local: StorageGetter;
	readonly #session: StorageGetter;
	readonly #rng: Rng;

	/** Categoria da pergunta na tela. */
	category = $derived(this.question ? this.#categoryOf(this.question) : undefined);

	constructor(options: SePassouGameOptions = {}) {
		this.#data = options.data ?? sePassouData;
		this.#categories = new Map(this.#data.categories.map((c) => [c.id, c]));
		this.#local = options.local ?? (() => undefined);
		this.#session = options.session ?? (() => undefined);
		this.#rng = options.rng ?? Math.random;
	}

	get totalCount(): number {
		return this.#data.questions.length;
	}

	get playerNames(): string[] {
		return this.players.map((p) => p.name);
	}

	/** Lê histórico e partida salvos. Chamar uma vez, no cliente (ex.: onMount). */
	load() {
		const ids = new Set(this.#data.questions.map((q) => q.id));
		this.#history = parseHistory(readItem(this.#local, HISTORY_KEY), ids);

		const match = parseMatch(readItem(this.#session, MATCH_KEY), STARTING_LIVES);
		if (match) {
			this.players = match.players;
			this.round = match.round;
			this.#lastLoserName = match.lastLoserName;
			this.selected = null;
			const question = this.#data.questions.find((q) => q.id === match.questionId);
			if (question) {
				this.question = question;
				this.phase = match.phase;
			} else if (match.phase === 'end') {
				this.phase = 'end';
			} else {
				// A pergunta salva sumiu num deploy novo: segue a partida com outra.
				this.question = this.#draw();
				this.phase = 'question';
				this.#saveMatch();
			}
		}
		this.loaded = true;
	}

	start(names: readonly string[]) {
		this.players = names.map((name) => ({ name, lives: STARTING_LIVES, eliminatedRound: null }));
		this.round = 1;
		this.selected = null;
		this.#lastLoserName = null;
		this.question = this.#draw();
		this.phase = 'question';
		this.#saveMatch();
	}

	reveal() {
		if (this.phase !== 'question') return;
		this.phase = 'revealed';
		this.#saveMatch();
	}

	/** Troca a pergunta antes de revelar (ruim ou alguém sabe de cor). Não conta rodada. */
	skip() {
		if (this.phase !== 'question') return;
		this.question = this.#draw();
		this.#saveMatch();
	}

	select(name: string) {
		if (this.phase !== 'revealed') return;
		if (this.alive.some((p) => p.name === name)) this.selected = name;
	}

	confirmLoss() {
		if (this.phase !== 'revealed' || this.selected === null) return;
		const player = this.players.find((p) => p.name === this.selected);
		if (!player) return;
		player.lives -= 1;
		if (player.lives === 0) player.eliminatedRound = this.round;
		this.#lastLoserName = player.name;
		this.selected = null;
		this.phase = 'result';
		this.#saveMatch();
	}

	next() {
		if (this.phase !== 'result') return;
		if (this.isOver) {
			this.phase = 'end';
		} else {
			this.round += 1;
			this.question = this.#draw();
			this.phase = 'question';
		}
		this.#saveMatch();
	}

	/** Nova partida com os mesmos jogadores; o histórico continua de onde parou. */
	playAgain() {
		this.start(this.playerNames);
	}

	changePlayers() {
		this.phase = 'setup';
		removeItem(this.#session, MATCH_KEY);
	}

	/** Saiu do jogo pelo "←": a partida salva é descartada. */
	leave() {
		removeItem(this.#session, MATCH_KEY);
	}

	/** Esquece as perguntas que já saíram. */
	resetHistory() {
		this.#history = emptyHistory();
		writeItem(this.#local, HISTORY_KEY, serializeHistory(this.#history));
	}

	#categoryOf(question: SePassouQuestion): SePassouCategory | undefined {
		return this.#categories.get(question.category);
	}

	/** Próxima pergunta em rodízio de categorias, gravando o histórico. */
	#draw(): SePassouQuestion {
		const result = drawQuestion(this.#data.questions, this.#history, this.#rng);
		this.#history = result.history;
		this.restarted = result.restarted;
		writeItem(this.#local, HISTORY_KEY, serializeHistory(result.history));
		return result.question;
	}

	#saveMatch() {
		if (this.phase === 'setup') return;
		const questionId = this.question?.id;
		if (questionId === undefined) return;
		writeItem(
			this.#session,
			MATCH_KEY,
			serializeMatch({
				phase: this.phase,
				players: this.players,
				round: this.round,
				questionId,
				lastLoserName: this.#lastLoserName
			})
		);
	}
}
