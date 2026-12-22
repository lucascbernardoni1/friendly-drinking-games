// Relógio do Tarja preta, no padrão do Paleta e do Meia palavra: o servidor não tem despertador,
// então o estado guarda a hora de abertura da fase de censura, e os celulares calculam o prazo pela
// hora do servidor, mandam o rascunho no fim do tempo e avisam para fechar a fase.
import type { TarjaPretaView } from './types.ts';

/** Folga após o prazo para receber envios automáticos em trânsito antes de aceitar `close`. */
export const CLOSE_GRACE_MS = 1500;
/** Revelação parada por isso: outro jogador também pode passar se o anfitrião tiver caído. */
export const HOST_AWAY_MS = 30000;
/** Margem do celular sobre as esperas do servidor, para o aviso não chegar cedo demais. */
const MARGIN_MS = 300;
/** Intervalo entre dois `close` do mesmo turno enquanto a censura não fecha. */
const CLOSE_RETRY_MS = 2000;

/** Fim do tempo de censura, na hora do servidor. */
export function deadlineOf({ openedAt, censorMs }: { openedAt: number; censorMs: number }): number {
	return openedAt + censorMs;
}

export function remainingMs(view: Pick<TarjaPretaView, 'openedAt' | 'censorMs'>, now: number): number {
	return Math.min(view.censorMs, Math.max(0, deadlineOf(view) - now));
}

/** O que este celular já mandou sozinho para o turno atual. */
export interface CensorSent {
	/** Partida e turno: os números de turno se repetem em "Jogar de novo". */
	key: string;
	censored: boolean;
	closeAt: number;
}

export const NOTHING_SENT: CensorSent = { key: '', censored: false, closeAt: -Infinity };

export type CensorDuty = { type: 'censor' } | { type: 'close' };

const keyOf = (view: Pick<TarjaPretaView, 'startedAt' | 'turn'>): string => `${view.startedAt}-${view.turn}`;

const sentFor = (view: Pick<TarjaPretaView, 'startedAt' | 'turn'>, sent: CensorSent): CensorSent =>
	sent.key === keyOf(view) ? sent : { ...NOTHING_SENT, key: keyOf(view) };

/**
 * O que este celular precisa enviar sozinho em `now`:
 * - em `censoring`: envia `censor` (auto) se for censor ativo com rascunho válido no fim do prazo, ou
 *   `close` quando todos os censores ativos travaram ou o prazo + folga passou;
 * - em `revealed` com `revealedAt === null` (rodada cancelada por `leave`, que não recebe `now`):
 *   envia `close` para o servidor carimbar `revealedAt` com o relógio real.
 */
export function censorDuty(
	view: TarjaPretaView,
	now: number,
	hasValidDraft: boolean,
	sentBefore: CensorSent
): CensorDuty | null {
	const me = view.players.find((p) => p.id === view.me);
	if (!me || me.left) return null;
	const sent = sentFor(view, sentBefore);

	if (view.phase === 'revealed' && view.revealedAt === null) {
		return now >= sent.closeAt + CLOSE_RETRY_MS ? { type: 'close' } : null;
	}
	if (view.phase !== 'censoring') return null;

	const deadline = deadlineOf(view);

	const inGraceWindow = now >= deadline && now <= deadline + CLOSE_GRACE_MS;
	if (!me.isDetective && hasValidDraft && !me.sent && !sent.censored && inGraceWindow) {
		return { type: 'censor' };
	}

	const activeCensors = view.players.filter((p) => !p.left && !p.isDetective);
	const everyoneSent = activeCensors.length > 0 && activeCensors.every((p) => p.sent);
	const due = everyoneSent || now >= deadline + CLOSE_GRACE_MS + MARGIN_MS;
	return due && now >= sent.closeAt + CLOSE_RETRY_MS ? { type: 'close' } : null;
}

export function recordSent(
	view: Pick<TarjaPretaView, 'startedAt' | 'turn'>,
	now: number,
	sent: CensorSent,
	duty: CensorDuty
): CensorSent {
	const base = sentFor(view, sent);
	return duty.type === 'censor' ? { ...base, censored: true } : { ...base, closeAt: now };
}

/**
 * Este celular pode avançar na revelação? O anfitrião, quando quiser. Outro jogador, só se o anfitrião
 * estiver desconectado e após a espera de segurança (a partir do carimbo real de `revealedAt`).
 */
export function canPass(
	view: Pick<TarjaPretaView, 'phase' | 'revealedAt' | 'me'>,
	now: number,
	{ isHost, hostConnected }: { isHost: boolean; hostConnected: boolean }
): boolean {
	if (view.phase !== 'revealed' || view.me === null) return false;
	if (isHost) return true;
	return !hostConnected && view.revealedAt !== null && now >= view.revealedAt + HOST_AWAY_MS + MARGIN_MS;
}
