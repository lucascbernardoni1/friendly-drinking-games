import { shuffle } from '#lib/utils/random.ts';
import { STARTING_LIVES, sePassouData } from './logic.ts';
import type { SePassouPhase, SePassouPlayer, SePassouQuestion } from './types.ts';

/**
 * Estado de uma partida de Se passou. Uma instância por página; os campos são
 * reativos (runes), então a UI só lê propriedades e chama métodos.
 *
 * O app não sabe quem é o host (é só quem está com o celular) nem os palpites:
 * ele mostra a pergunta, revela a resposta e registra quem perdeu a vida.
 */
export class SePassouGame {
	phase = $state<SePassouPhase>('setup');
	players = $state<SePassouPlayer[]>([]);
	round = $state(0);
	// Raw: pergunta é dado imutável; sem proxy, a comparação por referência no baralho funciona.
	question = $state.raw<SePassouQuestion | undefined>();
	/** Quem vai perder a vida nesta rodada (escolhido depois de revelar, antes de confirmar). */
	selected = $state<string | null>(null);

	#lastLoserName = $state<string | null>(null);
	/** Quem perdeu vida na última confirmação (para a tela de resultado). */
	lastLoser = $derived(this.players.find((p) => p.name === this.#lastLoserName));
	alive = $derived(this.players.filter((p) => p.lives > 0));
	/** Sobrou no máximo uma pessoa viva: a partida acaba no próximo `next()`. */
	isOver = $derived(this.alive.length <= 1);

	readonly #questions: readonly SePassouQuestion[];
	/** Perguntas ainda não usadas. Fica entre partidas para "Jogar de novo" não repetir. */
	#deck: SePassouQuestion[] = [];

	constructor(questions: readonly SePassouQuestion[] = sePassouData.questions) {
		this.#questions = questions;
	}

	start(names: readonly string[]) {
		this.players = names.map((name) => ({ name, lives: STARTING_LIVES, eliminatedRound: null }));
		this.round = 1;
		this.selected = null;
		this.#lastLoserName = null;
		this.question = this.#draw();
		this.phase = 'question';
	}

	reveal() {
		if (this.phase === 'question') this.phase = 'revealed';
	}

	/** Troca a pergunta antes de revelar (ruim ou alguém sabe de cor). Não conta rodada. */
	skip() {
		if (this.phase !== 'question') return;
		this.question = this.#draw();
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
	}

	next() {
		if (this.phase !== 'result') return;
		if (this.isOver) {
			this.phase = 'end';
			return;
		}
		this.round += 1;
		this.question = this.#draw();
		this.phase = 'question';
	}

	/** Nova partida com os mesmos jogadores; o baralho continua de onde parou. */
	playAgain() {
		this.start(this.playerNames);
	}

	changePlayers() {
		this.phase = 'setup';
	}

	get playerNames(): string[] {
		return this.players.map((p) => p.name);
	}

	/** Próxima pergunta do baralho; reembaralha quando acaba, evitando repetir a atual logo em seguida. */
	#draw(): SePassouQuestion | undefined {
		if (this.#deck.length === 0) {
			this.#deck = shuffle(this.#questions);
			const last = this.#deck.at(-1);
			if (this.#deck.length > 1 && last === this.question) {
				this.#deck.unshift(this.#deck.pop() as SePassouQuestion);
			}
		}
		return this.#deck.pop();
	}
}
