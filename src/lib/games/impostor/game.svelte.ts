import { shuffle, type Rng } from '#lib/utils/random.ts';
import { MIN_RECEIVERS, cleanCustomPair, dealRound, orientPair } from './deal.ts';
import { impostorData } from './logic.ts';
import type { Deal, Hand, ImpostorPair, ImpostorPhase, OrientedPair } from './types.ts';

/**
 * Toques logo depois de uma troca de tela são ignorados. A tela nova aparece por cima da
 * antiga com botões nos mesmos lugares: sem isso, um toque duplo em "Já vi, esconder"
 * mostraria a palavra do próximo, e um em "Revelar" pularia a revelação.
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
 * Cada método ignora a chamada fora da fase em que faz sentido e, se trocar de tela,
 * também logo depois da última troca (TAP_GUARD_MS).
 */
export class ImpostorGame {
	phase = $state<ImpostorPhase>('setup');
	players = $state<string[]>([]);
	round = $state(0);
	/** Quem fica de fora nesta rodada (sabe as palavras). Volta na rodada seguinte. */
	outName = $state<string | null>(null);
	/** O impostor é avisado e joga sem palavra. Escolhido no lobby; fica para as próximas rodadas. */
	impostorKnows = $state(false);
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

	setImpostorKnows(knows: boolean) {
		if (this.phase === 'lobby') this.impostorKnows = knows;
	}

	startRound() {
		if (!this.#ready('lobby')) return;
		this.#startDeal({ players: this.players, ...this.#drawPair() });
	}

	chooseOut() {
		if (this.#ready('lobby') && this.canSitOut) this.#go('pick-out');
	}

	setOut(name: string) {
		if (!this.#ready('pick-out') || !this.players.includes(name)) return;
		this.outName = name;
		this.#go('pass-out');
	}

	/** A pessoa de fora pegou o celular: mostra um par sorteado. */
	showPair() {
		if (!this.#ready('pass-out')) return;
		this.pair = this.#drawPair();
		this.#go('preview');
	}

	/** Troca o par mostrado. O anterior fica consumido: a pessoa de fora já o viu. */
	nextPair() {
		if (this.phase === 'preview') this.pair = this.#drawPair();
	}

	acceptPair() {
		if (!this.#ready('preview')) return;
		this.selectedImpostor = null;
		this.#go('pick-impostor');
	}

	writeOwn() {
		if (this.#ready('preview')) this.#go('custom');
	}

	/** Par escrito pela pessoa de fora. Devolve false (e não muda nada) se for inválido. */
	submitCustom(real: string, fake: string | null): boolean {
		if (!this.#ready('custom')) return false;
		const pair = cleanCustomPair(real, fake);
		if (!pair || (pair.fake === null) !== this.impostorKnows) return false;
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
		if (!this.#ready('pick-impostor') || !this.pair) return;
		if (name !== null && !this.receivers.includes(name)) return;
		this.#startDeal({ players: this.receivers, ...this.pair, impostor: name ?? undefined });
	}

	cancelOut() {
		const outPhases: ImpostorPhase[] = ['pick-out', 'pass-out', 'preview', 'custom', 'pick-impostor'];
		if (!outPhases.includes(this.phase) || !this.#settled()) return;
		this.#clearRound();
		this.#go('lobby');
	}

	/** O jogador da vez pegou o celular. */
	showWord() {
		if (this.#ready('pass')) this.#go('word');
	}

	hideWord() {
		if (!this.#ready('word') || !this.deal) return;
		if (this.handIndex < this.deal.hands.length - 1) {
			this.handIndex += 1;
			this.#go('pass');
		} else {
			this.#go('discuss');
		}
	}

	reveal() {
		if (this.#ready('discuss')) this.#go('reveal');
	}

	nextRound() {
		if (!this.#ready('reveal')) return;
		this.round += 1;
		this.#clearRound();
		this.#go('lobby');
	}

	changePlayers() {
		if (this.#ready('lobby')) this.#go('setup');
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

	/** Na fase pedida e longe o bastante da última troca de tela. */
	#ready(phase: ImpostorPhase): boolean {
		return this.phase === phase && this.#settled();
	}

	/** Se o impostor sabe, fica só a palavra da galera. */
	#drawPair(): OrientedPair {
		const pair = orientPair(this.#draw(), this.#rng);
		return this.impostorKnows ? { ...pair, fake: null } : pair;
	}

	#draw(): ImpostorPair {
		if (this.#deck.length === 0) this.#deck = shuffle(this.#pairs, this.#rng);
		return this.#deck.pop() as ImpostorPair;
	}
}
