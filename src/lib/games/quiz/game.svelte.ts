import { buildTurns, quizData } from './logic.ts';
import type { QuizPhase, QuizPlayer, QuizTurn } from './types.ts';

/**
 * Estado de uma partida de Quiz. Uma instância por página; os campos são
 * reativos (runes), então a UI só lê propriedades e chama métodos.
 *
 * Fluxo: setup → pass → question → feedback → pass → … → end
 */
export class QuizGame {
	phase = $state<QuizPhase>('setup');
	players = $state<QuizPlayer[]>([]);
	turns = $state<QuizTurn[]>([]);
	turnIndex = $state(0);
	/** Índice da alternativa escolhida no turno atual, ou null antes de responder. */
	selected = $state<number | null>(null);

	turn = $derived<QuizTurn | undefined>(this.turns[this.turnIndex]);
	player = $derived<QuizPlayer | undefined>(
		this.turn ? this.players[this.turn.playerIndex] : undefined
	);
	/** Cada jogador responde uma pergunta por rodada, então isto também é a pontuação máxima. */
	totalRounds = $derived(
		this.players.length > 0 ? Math.ceil(this.turns.length / this.players.length) : 0
	);
	round = $derived(this.players.length > 0 ? Math.floor(this.turnIndex / this.players.length) + 1 : 0);
	isLastTurn = $derived(this.turnIndex >= this.turns.length - 1);
	answeredCorrectly = $derived(
		this.selected !== null && this.turn?.options[this.selected]?.correct === true
	);

	start(names: readonly string[]) {
		this.players = names.map((name) => ({ name, score: 0 }));
		this.turns = buildTurns(names.length, quizData.questions);
		this.turnIndex = 0;
		this.selected = null;
		this.phase = 'pass';
	}

	/** O jogador da vez pegou o celular: mostra a pergunta. */
	reveal() {
		if (this.phase === 'pass') this.phase = 'question';
	}

	answer(optionIndex: number) {
		if (this.phase !== 'question' || !this.turn) return;
		this.selected = optionIndex;
		if (this.answeredCorrectly && this.player) this.player.score += 1;
		this.phase = 'feedback';
	}

	next() {
		if (this.phase !== 'feedback') return;
		if (this.isLastTurn) {
			this.phase = 'end';
			return;
		}
		this.turnIndex += 1;
		this.selected = null;
		this.phase = 'pass';
	}

	/** Nova partida com os mesmos jogadores e perguntas reembaralhadas. */
	playAgain() {
		this.start(this.players.map((p) => p.name));
	}

	changePlayers() {
		this.phase = 'setup';
	}

	get playerNames(): string[] {
		return this.players.map((p) => p.name);
	}
}
