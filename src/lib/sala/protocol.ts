// Mensagens trocadas entre o site e o servidor de salas. Site e servidor têm deploys separados:
// qualquer mudança incompatível aqui (ou no formato do estado salvo da sala) sobe PROTOCOL_VERSION.

export const PROTOCOL_VERSION = 6;
/** Nome da "party" no PartyServer: o Worker atende em /parties/sala/<CÓDIGO>. */
export const ROOM_PARTY = 'sala';
export const MAX_MEMBERS = 12;
/** Tamanho máximo de um nome (o cadastro de jogadores usa o mesmo limite). */
export const MAX_NAME_LENGTH = 20;

export const ROOM_GAME_IDS = [
	'chutometro',
	'impostor',
	'paleta',
	'sintonia',
	'cao',
	'meia-palavra',
	'quem-da-roda',
	'vai-na-onda',
	'relampago',
	'tarja-preta',
	'se-passou',
	'diferentao'
] as const;
/** Jogos que rodam em sala no servidor. */
export type RoomGameId = (typeof ROOM_GAME_IDS)[number];

export type RoomStage = 'lobby' | 'playing' | 'ended';

export type ClientMessage =
	| { t: 'join'; name: string; reclaim: boolean }
	| { t: 'leave' }
	| { t: 'start' }
	| { t: 'finish' }
	| { t: 'remove'; memberId: string }
	| { t: 'settings'; settings: unknown }
	| { t: 'carry'; carry: unknown }
	| { t: 'switch'; gameId: RoomGameId }
	| { t: 'game'; action: unknown };

export type RoomErrorCode =
	// Terminais: o cliente para de reconectar.
	| 'version'
	| 'not-found'
	| 'taken'
	| 'replaced'
	| 'removed'
	// Não terminais: aviso na tela, a conexão segue.
	| 'full'
	| 'name-taken'
	| 'name-offline'
	| 'not-enough'
	| 'invalid';

export const TERMINAL_ERRORS: ReadonlySet<RoomErrorCode> = new Set<RoomErrorCode>([
	'version',
	'not-found',
	'taken',
	'replaced',
	'removed'
]);

export interface MemberView {
	/** Id do lugar na sala (estável, mesmo se a pessoa trocar de aparelho). */
	id: string;
	name: string;
	connected: boolean;
	/** Entrou com a partida em andamento: joga a partir da próxima. */
	waiting: boolean;
}

/** Tudo o que um celular sabe da sala, já filtrado para ele. */
export interface RoomSnapshot<View = unknown> {
	code: string;
	gameId: RoomGameId;
	stage: RoomStage;
	hostId: string;
	/** Id do lugar de quem recebe, ou null se ainda não entrou. */
	me: string | null;
	members: MemberView[];
	settings: unknown;
	game: View | null;
	/** Hora do servidor no envio (ms): os celulares acertam o relógio por ela. */
	now: number;
}

export type ServerMessage = { t: 'state'; state: RoomSnapshot } | { t: 'error'; code: RoomErrorCode };

export function isRoomGameId(value: unknown): value is RoomGameId {
	return typeof value === 'string' && (ROOM_GAME_IDS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Lê uma mensagem vinda da rede. Qualquer coisa fora do formato vira null. */
export function parseClientMessage(raw: string): ClientMessage | null {
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isRecord(data)) return null;
	switch (data.t) {
		case 'join': {
			if (typeof data.name !== 'string') return null;
			const name = data.name.trim();
			if (name === '' || name.length > MAX_NAME_LENGTH) return null;
			return { t: 'join', name, reclaim: data.reclaim === true };
		}
		case 'leave':
		case 'start':
		case 'finish':
			return { t: data.t };
		case 'remove':
			return typeof data.memberId === 'string' ? { t: 'remove', memberId: data.memberId } : null;
		case 'settings':
			return { t: 'settings', settings: data.settings };
		case 'carry':
			return { t: 'carry', carry: data.carry };
		case 'switch':
			return isRoomGameId(data.gameId) ? { t: 'switch', gameId: data.gameId } : null;
		case 'game':
			return { t: 'game', action: data.action };
		default:
			return null;
	}
}
