// Regras puras do Diferentão: pontos da rodada e separação de grupos. Opções da partida, limpeza da resposta e
// agrupamento são os do Vai na onda. Sem JSON nem Svelte: roda no Node (testes), no servidor e no site.
import { answerKey } from '#lib/games/vai-na-onda/group.ts';
import type { DiferentaoAnswer } from './types.ts';

/** Pontos da rodada: 1 para resposta válida que ninguém mais escreveu. */
export function roundPoints(answers: readonly DiferentaoAnswer[]): Record<string, number> {
	const sizes = new Map<string, number>();
	for (const { group } of answers) if (group !== null) sizes.set(group, (sizes.get(group) ?? 0) + 1);
	return Object.fromEntries(
		answers.map(({ id, group, valid }) => [id, valid && group !== null && sizes.get(group) === 1 ? 1 : 0])
	);
}

/**
 * Respostas com o grupo separado, ou null se não há o que separar. Primeiro desfaz as junções do anfitrião; num
 * grupo só do app, separa as chaves diferentes ("cerveja" e "cereja", que o app junta como erro de digitação).
 */
export function splitGroup(answers: readonly DiferentaoAnswer[], group: string): DiferentaoAnswer[] | null {
	const members = answers.filter((a) => a.group === group);
	if (members.some((a) => a.auto !== group)) {
		return answers.map((a) => (a.group === group ? { ...a, group: a.auto } : a));
	}
	const ids = new Map<string, string>();
	for (const { id, text } of members) {
		const key = answerKey(text);
		if (!ids.has(key)) ids.set(key, `g-${id}`);
	}
	if (ids.size < 2) return null;
	return answers.map((a) => {
		if (a.group !== group) return a;
		const id = ids.get(answerKey(a.text))!;
		return { ...a, auto: id, group: id };
	});
}
