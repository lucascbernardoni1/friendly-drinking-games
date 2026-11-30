import { browser } from '$app/env';

/** Chave do localStorage onde a lista de jogadores fica salva. */
export const STORAGE_KEY = 'rodada:players';

/** Tamanho máximo de um nome (o cadastro também limita o input a isso). */
export const MAX_NAME_LENGTH = 20;

/** O mínimo de Storage que a lista usa (facilita trocar por outro armazenamento). */
type NameStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * Deixa a lista salva com as mesmas regras do cadastro: sem nome vazio, sem repetido
 * (ignorando maiúsculas) e no máximo MAX_NAME_LENGTH caracteres. Nome repetido quebraria
 * a lista do setup, e o storage pode ter sido editado à mão.
 */
function sanitize(names: readonly string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const raw of names) {
		const name = raw.trim().slice(0, MAX_NAME_LENGTH).trim();
		const key = name.toLocaleLowerCase();
		if (name === '' || seen.has(key)) continue;
		seen.add(key);
		result.push(name);
	}
	return result;
}

/**
 * Lista global de jogadores, compartilhada entre os jogos e salva no navegador.
 *
 * No prerender não existe localStorage: o HTML sai com a lista vazia e a página
 * chama `load()` no cliente (ex.: em `onMount`), renderizando o setup só depois
 * que `loaded` vira true.
 */
export class PlayerRoster {
	names = $state<string[]>([]);
	loaded = $state(false);

	#storage: () => NameStorage | undefined;

	constructor(storage: () => NameStorage | undefined) {
		this.#storage = storage;
	}

	/** Lê os nomes salvos. Qualquer problema (sem storage, JSON inválido, formato errado) vira lista vazia. */
	load() {
		try {
			const raw = this.#storage()?.getItem(STORAGE_KEY);
			const parsed: unknown = raw ? JSON.parse(raw) : [];
			this.names = isStringArray(parsed) ? sanitize(parsed) : [];
		} catch {
			this.names = [];
		}
		this.loaded = true;
	}

	/** Atualiza a lista e tenta salvar. Se o navegador recusar (modo privado, cota), segue só em memória. */
	save(names: readonly string[]) {
		this.names = [...names];
		try {
			this.#storage()?.setItem(STORAGE_KEY, JSON.stringify(this.names));
		} catch {
			// Sem onde salvar: a lista vale só até o próximo reload.
		}
	}
}

export const roster = new PlayerRoster(() => (browser ? localStorage : undefined));
