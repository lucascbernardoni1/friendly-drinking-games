import { shuffle, type Rng } from '#lib/utils/random.ts';
import { MAX_WORD_LENGTH, MIN_RECEIVERS, dealRound, orientPair, sameWord } from './deal.ts';
import { impostorData } from './logic.ts';
import type { Deal, Hand, ImpostorPair, ImpostorPhase, OrientedPair } from './types.ts';

/**
 * Toques logo depois de uma troca de tela são ignorados. Durante a transição o "Bora"
 * do próximo jogador aparece onde estava o "Já vi, esconder": sem isso, um toque duplo
 * mostraria a palavra do próximo para quem ainda está com o celular.
 */
export const TAP_GUARD_MS = 500;

export interface ImpostorGameOptions {
	pairs?: readonly ImpostorPair[];
	rng?: Rng;
	/** Relógio em ms (injetável para testar a proteção contra toque duplo). */
	now?: () => number;
}

/**
 * Estado de uma partida de Impostor. Uma instância por página; os campos são
 * reativos (runes), então a UI só lê propriedades e chama métodos.
 *
 * O app só sorteia, distribui as palavras e revela. Perguntas e votação são ao vivo.
 * Cada método ignora a chamada fora da fase em que faz sentido.
 */
export class ImpostorGame {
	phase = $state<ImpostorPhase>('setup');
	players = $state<string[]>([]);
	round = $state(0);
	/** Quem fica de fora nesta rodada (sabe as palavras). Volta na rodada seguinte. */
	outName = $state<string | null>(null);
	/** Par mostrado à pessoa de fora (sorteado ou escrito por ela). */
	pair = $state.raw<OrientedPair | null>(null);
	deal = $state.raw<Deal | null>(null);
	/** De quem é a vez na distribuição (índice em `deal.hands`). */
	handIndex = $state(0);
	/** Impostor tocado em "Quem vai ser o impostor?", antes de confirmar. */
	selectedImpostor = $state<string | null>(null);

	/** Quem recebe palavra nesta rodada, na ordem de passar o celular. */
	receivers = $derived(this.players.filter((name) => name !== this.outName));
	hand = $derived<Hand | undefined>(this.deal?.hands[this.handIndex]);
	canSitOut = $derived(this.players.length >= MIN_RECEIVERS + 1);

	readonly #pairs: readonly ImpostorPair[];
	readonly #rng: Rng;
	readonly #now: () => number;
	/** Pares ainda não usados. Fica entre rodadas e ao trocar jogadores, para não repetir. */
	#deck: ImpostorPair[] = [];
	/** Momento da última troca de fase (para a proteção contra toque duplo). */
	#changedAt = 0;

	constructor(options: ImpostorGameOptions = {}) {
		this.#pairs = options.pairs ?? impostorData.pairs;
		this.#rng = options.rng ?? Math.random;
		this.#now = options.now ?? (() => performance.now());
		if (this.#pairs.length === 0) throw new Error('Impostor: nenhum par para sortear.');
	}

	start(names: readonly string[]) {
		this.players = [...names];
		this.round = 1;
		this.#clearRound();
		this.#go('lobby');
	}

	startRound() {
		if (this.phase !== 'lobby') return;
		this.#startDeal({ players: this.players, ...orientPair(this.#draw(), this.#rng) });
	}

	chooseOut() {
		if (this.phase === 'lobby' && this.canSitOut) this.#go('pick-out');
	}

	setOut(name: string) {
		if (this.phase !== 'pick-out' || !this.players.includes(name)) return;
		this.outName = name;
		this.#go('pass-out');
	}

	/** A pessoa de fora pegou o celular: mostra um par sorteado. */
	showPair() {
		if (this.phase !== 'pass-out' || !this.#settled()) return;
		this.pair = orientPair(this.#draw(), this.#rng);
		this.#go('preview');
	}

	/** Troca o par mostrado. O anterior fica consumido: a pessoa de fora já o viu. */
	nextPair() {
		if (this.phase === 'preview') this.pair = orientPair(this.#draw(), this.#rng);
	}

	acceptPair() {
		if (this.phase !== 'preview') return;
		this.selectedImpostor = null;
		this.#go('pick-impostor');
	}

	writeOwn() {
		if (this.phase === 'preview') this.#go('custom');
	}

	/** Par escrito pela pessoa de fora. Devolve false (e não muda nada) se for inválido. */
	submitCustom(real: string, fake: string): boolean {
		if (this.phase !== 'custom') return false;
		const pair = { real: real.trim(), fake: fake.trim() };
		const valid =
			pair.real !== '' &&
			pair.fake !== '' &&
			pair.real.length <= MAX_WORD_LENGTH &&
			pair.fake.length <= MAX_WORD_LENGTH &&
			!sameWord(pair.real, pair.fake);
		if (!valid) return false;
		this.pair = pair;
		this.selectedImpostor = null;
		this.#go('pick-impostor');
		return true;
	}

	selectImpostor(name: string) {
		if (this.phase === 'pick-impostor' && this.receivers.includes(name)) {
			this.selectedImpostor = name;
		}
	}

	/** `null` sorteia o impostor entre quem recebe palavra. */
	pickImpostor(name: string | null) {
		if (this.phase !== 'pick-impostor' || !this.pair) return;
		if (name !== null && !this.receivers.includes(name)) return;
		this.#startDeal({ players: this.receivers, ...this.pair, impostor: name ?? undefined });
	}

	cancelOut() {
		const outPhases: ImpostorPhase[] = ['pick-out', 'pass-out', 'preview', 'custom', 'pick-impostor'];
		if (!outPhases.includes(this.phase)) return;
		this.#clearRound();
		this.#go('lobby');
	}

	/** O jogador da vez pegou o celular. */
	showWord() {
		if (this.phase === 'pass' && this.#settled()) this.#go('word');
	}

	hideWord() {
		if (this.phase !== 'word' || !this.deal || !this.#settled()) return;
		if (this.handIndex < this.deal.hands.length - 1) {
			this.handIndex += 1;
			this.#go('pass');
		} else {
			this.#go('discuss');
		}
	}

	reveal() {
		if (this.phase === 'discuss') this.#go('reveal');
	}

	nextRound() {
		if (this.phase !== 'reveal') return;
		this.round += 1;
		this.#clearRound();
		this.#go('lobby');
	}

	changePlayers() {
		if (this.phase === 'lobby') this.#go('setup');
	}

	#startDeal(input: Parameters<typeof dealRound>[0]) {
		this.deal = dealRound(input, this.#rng);
		this.handIndex = 0;
		this.#go('pass');
	}

	#clearRound() {
		this.outName = null;
		this.pair = null;
		this.deal = null;
		this.handIndex = 0;
		this.selectedImpostor = null;
	}

	#go(phase: ImpostorPhase) {
		this.phase = phase;
		this.#changedAt = this.#now();
	}

	#settled(): boolean {
		return this.#now() - this.#changedAt >= TAP_GUARD_MS;
	}

	#draw(): ImpostorPair {
		if (this.#deck.length === 0) this.#deck = shuffle(this.#pairs, this.#rng);
		return this.#deck.pop() as ImpostorPair;
	}
}
