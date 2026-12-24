// Sessão de uma página com uma sala: conexão, criar/entrar, nome, erros, avisos, link no hash, compartilhar
// e tela acesa. Comum a todo jogo de sala; a página só decide as telas da partida (`screen === 'jogo' | 'fim'`).
// Só do site (usa runes, `$app` e o navegador): o servidor nunca importa este arquivo.
import { goto, replaceState } from '$app/navigation';
import { resolve } from '$app/paths';
import { getGame } from '#lib/games/index.ts';
import { askConfirm } from '#lib/utils/confirm.svelte.ts';
import { keepScreenOn } from '#lib/utils/wakeLock.ts';
import { SalaClient } from './client.svelte.ts';
import { generateRoomCode, normalizeRoomCode } from './code.ts';
import { loadClientId, loadName, saveName } from './identity.ts';
import {
	MAX_MEMBERS,
	MAX_NAME_LENGTH,
	type ClientMessage,
	type MemberView,
	type RoomErrorCode,
	type RoomGameId
} from './protocol.ts';

export type SalaScreen =
	| 'erro'
	| 'inicio'
	| 'codigo'
	| 'nome'
	| 'conectando'
	| 'espera'
	| 'aguardando'
	| 'jogo'
	| 'fim';

export type SalaFatal = Extract<RoomErrorCode, 'not-found' | 'version' | 'replaced' | 'removed'>;

export const SALA_FATAL_TEXT: Record<SalaFatal, string> = {
	'not-found': 'Essa sala não existe. Confira o código.',
	version: 'O site atualizou. Recarregue a página.',
	replaced: 'Seu lugar na sala foi aberto em outra aba ou aparelho.',
	removed: 'Você saiu da sala.'
};

export interface SalaSessionOptions {
	gameId: RoomGameId;
	/** Caminho da página do jogo, já resolvido (`resolve('<rota>/')`): hash e link de compartilhar. */
	route: string;
	/** Mínimo de pessoas para começar (texto do aviso `not-enough`). */
	minPlayers: number;
	/** O que mandar no `carry` ao criar a sala (ex.: histórico salvo no celular). */
	initialCarry?: () => unknown;
}

type LocalScreen = 'inicio' | 'codigo' | 'nome';

// Os getters só são chamados no navegador (ações e mount), nunca no prerender.
const local = () => localStorage;

/** Crie durante a inicialização do componente: o construtor liga a tela acesa com `$effect`. */
export class SalaSession<View> {
	readonly gameId: RoomGameId;
	readonly minPlayers: number;

	client = $state<SalaClient<View> | null>(null);
	localScreen = $state<LocalScreen>('inicio');
	fatal = $state<SalaFatal | null>(null);
	/** Código da última sala (para "Entrar de novo" depois de ser tirado). */
	lastCode = $state<string | null>(null);
	/** Aviso na tela atual (erro não terminal). Some na próxima ação. */
	notice = $state<string | null>(null);
	nameInput = $state('');
	codeInput = $state('');
	/** Escolha do próximo jogo aberta (SalaHeader mostra, só para o anfitrião e fora da partida). */
	pickingGame = $state(false);
	canShare = $state(false);
	copied = $state(false);

	/** Nome confirmado e ainda não visto na sala: na reconexão, o `join` vai de novo. */
	#joinName = $state<string | null>(null);
	/** Última combinação sala:jogo para a qual o `initialCarry` do anfitrião já foi enviado. */
	#carrySentFor: string | null = null;
	/** Conexão em que a pergunta "É você?" está aberta. */
	#reclaimAsked: SalaClient<View> | null = null;
	#copiedTimer: ReturnType<typeof setTimeout> | undefined;
	readonly #route: string;
	readonly #initialCarry?: () => unknown;

	#rawSnapshot = $derived(this.client?.snapshot ?? null);
	/** A sala está em outro jogo: os campos ficam vazios enquanto a página redireciona. */
	switching = $derived.by(() => this.#rawSnapshot !== null && this.#rawSnapshot.gameId !== this.gameId);

	snapshot = $derived(this.switching ? null : this.#rawSnapshot);
	view = $derived(this.switching ? null : (this.client?.game ?? null));
	me = $derived(this.switching ? null : (this.client?.me ?? null));
	host = $derived(this.switching ? null : (this.client?.host ?? null));
	isHost = $derived(!this.switching && (this.client?.isHost ?? false));
	hostName = $derived(this.host?.name ?? 'quem criou');
	inRoom = $derived(this.client !== null && this.client.status !== 'closed');

	screen: SalaScreen = $derived.by(() => {
		if (this.fatal) return 'erro';
		if (this.switching) return 'conectando';
		if (!this.client) return this.localScreen;
		if (!this.snapshot) return 'conectando';
		if (!this.me) return this.#joinName !== null ? 'conectando' : 'nome';
		if (this.snapshot.stage === 'lobby') return 'espera';
		if (this.snapshot.stage === 'ended') return 'fim';
		if (this.me.waiting || !this.view) return 'aguardando';
		return 'jogo';
	});

	constructor(options: SalaSessionOptions) {
		this.gameId = options.gameId;
		this.minPlayers = options.minPlayers;
		this.#route = options.route;
		this.#initialCarry = options.initialCarry;

		// Tela acesa o tempo todo dentro da sala (espera, partida e fim).
		$effect(() => {
			if (!this.inRoom) return;
			return keepScreenOn();
		});

		// A sala mudou (ou já estava) em outro jogo: fecha sem sair da sala e vai para a rota certa.
		let navigated = false;
		$effect(() => {
			const raw = this.#rawSnapshot;
			if (!raw || raw.gameId === this.gameId || navigated) return;
			navigated = true;
			const target = `${resolve(getGame(raw.gameId).route)}#${raw.code}`;
			this.client?.close();
			void goto(target, { replaceState: true });
		});

		// Envia o histórico local do anfitrião ao abrir ou trocar para um jogo que usa `initialCarry`.
		$effect(() => {
			const snap = this.snapshot;
			if (!snap || !this.isHost || snap.stage !== 'lobby' || !this.#initialCarry) return;
			if (this.client?.status !== 'open') return;
			const key = `${snap.code}:${this.gameId}`;
			if (this.#carrySentFor === key) return;
			this.#carrySentFor = key;
			const carry = this.#initialCarry();
			if (carry !== null && carry !== undefined) this.client.send({ t: 'carry', carry });
		});
	}

	/** Para o `onMount` da página: entra na sala do link, se houver. Devolve a limpeza. */
	mount(): () => void {
		this.canShare =
			typeof navigator.share === 'function' || typeof navigator.clipboard?.writeText === 'function';
		const code = normalizeRoomCode(decodeURIComponent(location.hash.slice(1)));
		if (code) this.connect(code);
		return () => {
			clearTimeout(this.#copiedTimer);
			this.client?.close();
		};
	}

	connect(code: string, create = false) {
		this.client?.close();
		this.fatal = null;
		this.notice = null;
		this.lastCode = code;
		if (!this.nameInput) this.nameInput = loadName(local);
		this.#setHash(code);
		const next: SalaClient<View> = new SalaClient<View>({
			code,
			clientId: loadClientId(local),
			create: create ? this.gameId : undefined,
			onopen: () => {
				// Já tinha lugar: o snapshot novo confirma (ou a sala avisa que o lugar foi perdido).
				if (next.me) this.#joinName = null;
				if (this.#joinName === null || next.me) return;
				next.send({ t: 'join', name: this.#joinName, reclaim: false });
			},
			onerror: (error) => this.#handleError(next, error)
		});
		this.client = next;
	}

	goHome() {
		this.client?.close();
		this.client = null;
		this.fatal = null;
		this.notice = null;
		this.#joinName = null;
		this.#carrySentFor = null;
		this.localScreen = 'inicio';
		this.#setHash(null);
	}

	openName() {
		this.notice = null;
		this.nameInput = loadName(local);
		this.localScreen = 'nome';
	}

	openCode() {
		this.notice = null;
		this.localScreen = 'codigo';
	}

	submitName(event: SubmitEvent) {
		event.preventDefault();
		const name = this.nameInput.trim().slice(0, MAX_NAME_LENGTH).trim();
		if (!name) {
			this.notice = 'Escreva seu nome.';
			return;
		}
		this.notice = null;
		saveName(local, name);
		this.#joinName = name;
		if (!this.client) {
			this.connect(generateRoomCode(), true);
		} else {
			this.client.send({ t: 'join', name, reclaim: false });
		}
	}

	submitCode(event: SubmitEvent) {
		event.preventDefault();
		const code = normalizeRoomCode(this.codeInput);
		if (!code) {
			this.notice = 'O código tem 4 letras.';
			return;
		}
		this.nameInput = loadName(local);
		this.connect(code);
	}

	leave() {
		if (this.client && this.me) this.client.send({ t: 'leave' });
		this.client?.close();
	}

	/** Começa a partida (anfitrião). Com `settings`, manda as escolhas da partida antes. */
	start(settings?: unknown) {
		this.notice = null;
		if (settings !== undefined) this.client?.send({ t: 'settings', settings });
		this.client?.send({ t: 'start' });
	}

	sendRoom(msg: ClientMessage): boolean {
		return this.client?.send(msg) ?? false;
	}

	/** Troca o jogo da sala mantendo todas as pessoas conectadas (só anfitrião, fora da partida). */
	switchGame(gameId: RoomGameId): boolean {
		if (!this.client || gameId === this.gameId) return false;
		this.notice = null;
		if (!this.client.send({ t: 'switch', gameId })) {
			this.notice = 'Sem conexão. Tente de novo quando voltar.';
			return false;
		}
		return true;
	}

	/** Abre a escolha do próximo jogo. No meio da partida, encerra antes: ela abre quando a sala confirmar. */
	pickGame() {
		this.notice = null;
		if (this.snapshot?.stage === 'playing' && !this.sendRoom({ t: 'finish' })) {
			this.notice = 'Sem conexão. Tente de novo quando voltar.';
			return;
		}
		this.pickingGame = true;
	}

	/** Ação do jogo. Sem conexão, devolve false e avisa na tela. */
	send(action: unknown): boolean {
		if (!this.client) return false;
		this.notice = null;
		if (!this.client.send({ t: 'game', action })) {
			this.notice = 'Sem conexão. Tente de novo quando voltar.';
			return false;
		}
		return true;
	}

	/** Pergunta e encerra a partida (anfitrião). `text` diz o que acontece com o placar. */
	async confirmFinish(text = 'O placar fica como está.') {
		const ok = await askConfirm({
			title: 'Encerrar a partida agora?',
			text,
			accept: 'Encerrar',
			key: () => this.snapshot?.stage
		});
		if (ok) this.sendRoom({ t: 'finish' });
	}

	async removeMember(member: Pick<MemberView, 'id' | 'name'>) {
		const { id, name } = member;
		const ok = await askConfirm({
			title: `Tirar ${name} da sala?`,
			accept: 'Tirar',
			key: () => this.snapshot?.members.some((m) => m.id === id)
		});
		if (ok) this.client?.send({ t: 'remove', memberId: id });
	}

	/** O nome é de alguém que caiu: pode ser a mesma pessoa voltando por outro aparelho. */
	async #askReclaim(from: SalaClient<View>) {
		// Reconexão com a pergunta aberta: o join vai de novo e o erro volta, mas basta perguntar uma vez.
		if (this.#reclaimAsked === from) return;
		this.#reclaimAsked = from;
		const name = this.#joinName ?? this.nameInput.trim();
		const ok = await askConfirm({
			title: 'É você?',
			text: `Já tem alguém chamado ${name} na sala, desconectado.`,
			accept: 'Sou eu',
			cancel: 'Não sou eu',
			key: () => this.client === from && this.fatal === null
		});
		this.#reclaimAsked = null;
		if (from !== this.client || this.fatal !== null) return;
		if (ok) {
			from.send({ t: 'join', name, reclaim: true });
		} else {
			this.#joinName = null;
			this.notice = 'Então escolha outro nome.';
		}
	}

	async shareLink() {
		if (!this.client) return;
		const url = `${new URL(this.#route, location.origin).href}#${this.client.code}`;
		if (typeof navigator.share === 'function') {
			try {
				await navigator.share({ url });
			} catch {
				// Cancelado: nada a fazer.
			}
			return;
		}
		try {
			await navigator.clipboard.writeText(url);
			this.copied = true;
			clearTimeout(this.#copiedTimer);
			this.#copiedTimer = setTimeout(() => (this.copied = false), 2000);
		} catch {
			// Sem permissão: o código grande na tela basta.
		}
	}

	clearNotice() {
		this.notice = null;
	}

	#setHash(code: string | null) {
		replaceState(code ? `${this.#route}#${code}` : this.#route, {});
	}

	#noticeText(error: RoomErrorCode): string | null {
		switch (error) {
			case 'full':
				return `Sala cheia: no máximo ${MAX_MEMBERS} pessoas.`;
			case 'name-taken':
				return 'Já tem alguém com esse nome na sala.';
			case 'not-enough':
				return `Precisa de pelo menos ${this.minPlayers} pessoas pra começar.`;
			default:
				return null;
		}
	}

	#handleError(from: SalaClient<View>, error: RoomErrorCode) {
		if (from !== this.client) return;
		from.clearError();
		switch (error) {
			case 'taken':
				// Código sorteado já em uso: outro, sem a pessoa perceber.
				this.connect(generateRoomCode(), true);
				return;
			case 'not-found':
			case 'version':
			case 'replaced':
			case 'removed':
				this.fatal = error;
				this.#joinName = null;
				return;
			case 'name-offline':
				void this.#askReclaim(from);
				return;
			case 'name-taken':
			case 'full':
				this.#joinName = null;
				this.notice = this.#noticeText(error);
				return;
			case 'not-enough':
				this.notice = this.#noticeText(error);
				return;
			case 'invalid':
				// Ação fora de hora (ex.: dois toques): o próximo snapshot já põe a tela no lugar.
				return;
		}
	}
}
