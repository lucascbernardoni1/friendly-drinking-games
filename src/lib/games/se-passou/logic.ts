import rawData from './data.json';
import type { SePassouData, SePassouQuestion } from './types.ts';

/** Vidas de cada jogador no começo da partida. */
export const STARTING_LIVES = 3;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** true se for "AAAA-MM-DD" e uma data que existe (rejeita 2026-02-30). */
function isIsoDate(value: string): boolean {
	const match = ISO_DATE.exec(value);
	if (!match) return false;
	const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	);
}

/**
 * Garante em tempo de build que o data.json é consistente. O tipo do parâmetro
 * faz o TypeScript validar a estrutura; aqui checamos o que o tipo não cobre.
 */
export function validateSePassouData(data: SePassouData): SePassouData {
	if (data.questions.length === 0) throw new Error('se-passou/data.json: nenhuma pergunta.');
	const seen = new Set<string>();
	data.questions.forEach((q, i) => {
		const where = `se-passou/data.json: pergunta ${i + 1} ("${q.question}")`;
		if (q.question.trim() === '') throw new Error(`${where} está vazia.`);
		if (!Number.isFinite(q.answer)) throw new Error(`${where} tem "answer" que não é um número.`);
		if (seen.has(q.question)) throw new Error(`${where} está repetida.`);
		if (q.asOf !== undefined && !isIsoDate(q.asOf)) {
			throw new Error(`${where} tem "asOf" inválido (use AAAA-MM-DD).`);
		}
		seen.add(q.question);
	});
	return data;
}

export const sePassouData = validateSePassouData(rawData);

// Separador de milhar só a partir de 5 dígitos: anos ficam "1888" e não "1.888".
const numberFormat = new Intl.NumberFormat('pt-BR', { useGrouping: 'min2', maximumFractionDigits: 2 });

/** Resposta pronta para exibir: "72 km/h", "384.400 km", "13,29 km", "1888". */
export function formatAnswer(q: SePassouQuestion): string {
	const value = numberFormat.format(q.answer);
	return q.unit ? `${value} ${q.unit}` : value;
}

/** "2026-11-30" → "30/11/26". Montado da string, sem Date, para não depender de fuso. */
export function formatAsOf(iso: string): string {
	const [year = '', month = '', day = ''] = iso.split('-');
	return `${day}/${month}/${year.slice(-2)}`;
}
