// Fundo de cada tema de categoria: cor chapada (token de app.css) e desenhos SVG espalhados.
// Os desenhos são sorteados uma vez, com semente fixa, numa cena maior que o card: nada se repete em
// ladrilho e o fundo é o mesmo em todo celular. Cores escritas à mão: data URI não lê variável CSS.
import type { Rng } from '#lib/utils/random.ts';
import { createSeededRng } from '#lib/utils/seeded.ts';
import type { CategoryTheme } from './temas.ts';

/** Tamanho da cena em px. A largura cobre `--content-width`; a altura, o card mais alto. */
export const SCENE_WIDTH = 560;
export const SCENE_HEIGHT = 900;

interface Scatter {
	/** Desenhos centrados em 0,0, com uns 30px de lado. Repetir um na lista faz ele sair mais. */
	motifs: readonly string[];
	/** Distância mínima entre dois desenhos, em px. */
	gap: number;
	/** Giro máximo para cada lado, em graus (180 = qualquer posição). */
	turn: number;
	/** Menor e maior escala. */
	scale: readonly [number, number];
	/** 1 para desenhos coloridos; o padrão deixa o traço preto como marca d'água. */
	opacity?: number;
}

export interface CategoryBackground {
	/** Token de cor de app.css, sem `--`. */
	color: string;
	/** SVG fixo, embaixo dos desenhos espalhados. */
	base?: string;
	scatter?: Scatter;
}

/** Preenchido em vez de contornado. */
const FILL = 'fill="#111" stroke="none"';
const WATERMARK = 0.32;

/** Marca d'água com as medidas usadas na maioria dos temas. */
function drawings(motifs: readonly string[], turn = 25, gap = 45): Scatter {
	return { motifs, gap, turn, scale: [0.8, 1.2] };
}

function stripes(width: number, attrs: string): string {
	let d = '';
	for (let x = 0; x < SCENE_WIDTH; x += width * 2) d += `M${x} 0h${width}v${SCENE_HEIGHT}h-${width}z`;
	return `<path d="${d}" ${attrs}/>`;
}

function rows(height: number, attrs: string): string {
	let d = '';
	for (let y = 0; y < SCENE_HEIGHT; y += height * 2) d += `M0 ${y}h${SCENE_WIDTH}v${height}H0z`;
	return `<path d="${d}" ${attrs}/>`;
}

/** Calçadão de Copacabana: faixas onduladas. */
function promenade(): string {
	let d = '';
	for (let y = -20; y < SCENE_HEIGHT; y += 56) {
		d += `M0 ${y}`;
		for (let x = 0; x < SCENE_WIDTH; x += 80) d += `q20-24 40 0t40 0`;
		d += `v28`;
		for (let x = SCENE_WIDTH; x > 0; x -= 80) d += `q-20 24-40 0t-40 0`;
		d += 'z';
	}
	return `<path d="${d}" fill="#111" fill-opacity=".15"/>`;
}

/** Raios de cartaz saindo de um ponto fora do centro. */
function rays(): string {
	const [cx, cy, radius, count] = [400, 60, 1100, 18];
	let d = '';
	for (let i = 0; i < count; i++) {
		const from = (i / count) * Math.PI * 2;
		const to = from + Math.PI / count;
		const point = (angle: number) =>
			`${Math.round(cx + Math.cos(angle) * radius)} ${Math.round(cy + Math.sin(angle) * radius)}`;
		d += `M${cx} ${cy}L${point(from)}L${point(to)}z`;
	}
	return `<path d="${d}" fill="#111" fill-opacity=".13"/>`;
}

/** Azulejo: grade com um losango e um círculo em cada peça. */
function tiles(): string {
	let d = '';
	for (let y = 0; y < SCENE_HEIGHT; y += 40) {
		for (let x = 0; x < SCENE_WIDTH; x += 40) {
			d += `M${x} ${y}h40v40M${x + 20} ${y + 5}l15 15-15 15-15-15zM${x + 16} ${y + 20}a4 4 0 1 0 8 0a4 4 0 1 0-8 0`;
		}
	}
	return `<path d="${d}" fill="none" stroke="#111" stroke-opacity=".2" stroke-width="2"/>`;
}

const PAW = `<g ${FILL}><path d="M0 0c6 0 11 6 11 10 0 5-6 4-11 4s-11 1-11-4C-11 6-6 0 0 0z"/><ellipse cx="-12" cy="-2" rx="3.4" ry="4.8" transform="rotate(-28 -12 -2)"/><ellipse cx="-4.8" cy="-9" rx="3.6" ry="5.2" transform="rotate(-8 -4.8 -9)"/><ellipse cx="4.8" cy="-9" rx="3.6" ry="5.2" transform="rotate(8 4.8 -9)"/><ellipse cx="12" cy="-2" rx="3.4" ry="4.8" transform="rotate(28 12 -2)"/></g>`;
const STAR_DOT = '<circle r="1.7" fill="#fff" stroke="none"/>';
const STAR_SPARK = '<path d="M0-8Q1-1 8 0 1 1 0 8-1 1-8 0-1-1 0-8z" fill="#FFC900" stroke="none"/>';
const STAR_FIVE =
	'<path d="M0-15L4.4-5.4 14.5-4.6 6.8 2.3 9.2 12.6 0 7.2-9.2 12.6-6.8 2.3-14.5-4.6-4.4-5.4z"/>';
const SOCCER_BALL = `<circle r="14"/><path d="M0-6L5.7-1.9 3.5 4.9H-3.5L-5.7-1.9z" ${FILL}/><path d="M0-6V-14M5.7-1.9L13.3-4.3M3.5 4.9L8.2 11.3M-3.5 4.9L-8.2 11.3M-5.7-1.9L-13.3-4.3"/>`;
const BASKETBALL =
	'<circle r="14"/><path d="M-14 0H14M0-14V14M-10-10Q-2 0-10 10M10-10Q2 0 10 10"/>';
const TENNIS_BALL = '<circle r="10"/><path d="M-7-7Q0 0-7 7M7-7Q0 0 7 7"/>';
const HEART = '<path d="M0 13C-20-1-12-15-4-12-1-11 0-7 0-7S1-11 4-12C12-15 20-1 0 13z"/>';
const BOLT = `<path d="M4-15L-9 3H-1L-4 15 9-3H1z"/>`;
const BULB =
	'<path d="M-5 7C-5 2-11 0-11-6A11 11 0 0 1 11-6C11 0 5 2 5 7zM-5 11H5M-3 15H3M-4-5L0-1 4-5M0-1V7"/>';
const QUESTION = `<path d="M-7-7C-7-17 8-17 8-7 8 0 0-1 0 6"/><circle cy="13" r="2.6" ${FILL}/>`;
const FACE = '<circle r="14"/>';
const EYES = `<circle cx="-5" cy="-4" r="2" ${FILL}/><circle cx="5" cy="-4" r="2" ${FILL}/>`;

export const BACKGROUNDS: Record<CategoryTheme, CategoryBackground> = {
	animais: { color: 'lime', scatter: { motifs: [PAW], gap: 40, turn: 180, scale: [0.6, 1.25] } },
	arte: {
		color: 'white',
		scatter: {
			motifs: ['#FF90E8', '#FFC900', '#90A8ED', '#23A094', '#C4A1FF'].map(
				(c) =>
					`<g fill="${c}" stroke="none"><path d="M-12-4C-14-14-2-16 3-12 10-15 17-6 12 1 16 9 6 15 0 11-8 16-17 6-12-4z"/><circle cx="17" cy="11" r="3.4"/><circle cx="-16" cy="13" r="2.2"/></g>`
			),
			gap: 42,
			turn: 180,
			scale: [0.5, 1.4],
			opacity: 1
		}
	},
	bizarro: {
		color: 'pink',
		scatter: drawings([
			`<path d="M-16 0Q0-17 16 0 0 17-16 0z"/><circle r="5" ${FILL}/>`,
			'<path d="M0 0C0-4 6-3 6 1 6 7-3 9-7 4-12-3-5-12 3-11 13-10 16 2 10 9"/>',
			QUESTION,
			`<ellipse cy="3" rx="16" ry="6"/><path d="M-8-1C-8-13 8-13 8-1M-9 11L-12 16M0 12V17M9 11L12 16"/>`
		])
	},
	brasil: { color: 'yellow', base: promenade() },
	casa: { color: 'cyan', base: tiles() },
	ciencia: {
		color: 'cyan',
		scatter: drawings([
			`<ellipse rx="16" ry="6"/><ellipse rx="16" ry="6" transform="rotate(60)"/><ellipse rx="16" ry="6" transform="rotate(120)"/><circle r="2.6" ${FILL}/>`,
			`<path d="M-5-15H5M-3-15V-5L-12 11Q-13 15-9 15H9Q13 15 12 11L3-5V-15M-8 5H8"/>`,
			'<path d="M-9 0H9M0-9V9"/>',
			`<path d="M-9 0H9"/><circle cy="-8" r="2.4" ${FILL}/><circle cy="8" r="2.4" ${FILL}/>`,
			'<path d="M-13-8Q-9-12-5-9H13M-5-9Q-5 4-10 11M6-9Q3 12 11 10"/>'
		])
	},
	cinema: {
		color: 'velvet',
		scatter: {
			motifs: [
				'<path d="M-16-9H16V-4A4 4 0 0 0 16 4V9H-16V4A4 4 0 0 0-16-4z"/><path d="M7-9V9" stroke-dasharray="3 4"/>',
				'<path d="M-14-3H14V13H-14zM-14-3L-15-9 12-15 14-9-14-3M-6-11L-2-6M3-13L7-8"/>',
				'<circle r="14"/><circle cy="-7" r="3"/><circle cx="7" r="3"/><circle cy="7" r="3"/><circle cx="-7" r="3"/>',
				'<path d="M-10-4H10L7 15H-7zM-10-4C-15-10-8-14-5-11-4-17 5-17 5-11 10-14 15-9 10-4M-3-4L-2 15M4-4L3 15"/>'
			].map((motif) => `<g stroke="#FFC900">${motif}</g>`),
			gap: 48,
			turn: 25,
			scale: [0.8, 1.2],
			opacity: 0.75
		}
	},
	comida: {
		color: 'white',
		base: stripes(22, 'fill="#FF7A66" fill-opacity=".5"') + rows(22, 'fill="#FF7A66" fill-opacity=".5"')
	},
	contas: {
		color: 'tan',
		scatter: drawings([
			'<path d="M-15-9H15V9H-15zM-10-4V4M-6-4V4M-3-4V4M2-4V4M5-4V4M10-4V4"/>',
			'<circle r="12"/><path d="M4-5C1-8-5-7-5-3-5 1 5-1 5 3 5 7-2 8-5 5M0-9V9"/>',
			'<path d="M-13-10H13V13H-13zM-13-3H13M-6-14V-7M6-14V-7M-5 5L-1 9 6 1"/>',
			'<path d="M-11-6H8V6Q8 13 1 13H-4Q-11 13-11 6zM8-3H12Q15-3 15 1T8 6M-6-10V-15M0-10V-15"/>'
		])
	},
	corpo: {
		color: 'pink',
		scatter: drawings(
			[
				HEART,
				'<path d="M-8 3L3-8C1-14 9-17 10-10 17-9 14-1 8-3L-3 8C-1 14-9 17-10 10-17 9-14 1-8 3z"/>',
				'<path d="M0-9C5-14 13-12 12-3 11 4 9 14 5 14 2 14 3 5 0 5S-2 14-5 14C-9 14-11 4-12-3-13-12-5-14 0-9z"/>',
				`<path d="M-16 0Q0-14 16 0 0 14-16 0z"/><circle r="4.5" ${FILL}/>`
			],
			40
		)
	},
	cotidiano: {
		color: 'yellow',
		scatter: drawings([
			'<path d="M-11-8H8V6Q8 13 1 13H-4Q-11 13-11 6zM8-5H12Q15-5 15-1T8 5"/>',
			'<circle cx="-8" r="6"/><path d="M-2 0H15V6M9 0V5"/>',
			'<path d="M-6-14H6V1L13 8Q15 14 8 14H3L-6 5zM-6-9H6"/>',
			'<path d="M0-15V-11M-13 3C-13-15 13-15 13 3zM-4 3Q0 11 4 3"/>',
			'<circle r="13"/><path d="M0-8V0L6 4"/>'
		])
	},
	cultura: {
		color: 'lilac',
		scatter: drawings([
			`<path d="M-9-8H9C16-8 17 9 12 10 8 10 7 4 4 4H-4C-7 4-8 10-12 10-17 9-16-8-9-8zM-9-4V2M-12-1H-6"/><circle cx="7" cy="-3" r="1.8" ${FILL}/><circle cx="11" cy="0" r="1.8" ${FILL}/>`,
			BOLT,
			'<path d="M-13 4V0A13 13 0 0 1 13 0V4M-13 2H-8V12H-13zM8 2H13V12H8z"/>',
			'<path d="M-8-15H8V15H-8zM-2 11H2M-8 7H8"/>',
			HEART
		])
	},
	espaco: {
		color: 'night',
		scatter: {
			motifs: [...Array<string>(9).fill(STAR_DOT), STAR_SPARK],
			gap: 19,
			turn: 20,
			scale: [0.45, 1.5],
			opacity: 1
		}
	},
	esporte: {
		color: 'field',
		scatter: drawings(
			[
				SOCCER_BALL,
				BASKETBALL,
				TENNIS_BALL,
				'<path d="M-8-13H8V-3Q8 5 0 5T-8-3zM-8-9H-14Q-14 0-7 0M8-9H14Q14 0 7 0M0 5V12M-7 13H7"/>'
			],
			40,
			46
		)
	},
	famosos: {
		color: 'lilac',
		scatter: drawings(
			[
				STAR_FIVE,
				STAR_FIVE,
				`<path d="M-16-5H16M-15-5Q-15 7-8 7T-1-5M1-5Q1 7 8 7T15-5" ${FILL}/><path d="M-16-5H16"/>`,
				'<path d="M-14-6H-7L-4-11H4L7-6H14V11H-14z"/><circle cy="2" r="6"/>'
			],
			30
		)
	},
	futebol: {
		color: 'field',
		base: stripes(56, 'fill="#111" fill-opacity=".08"'),
		scatter: { motifs: [SOCCER_BALL], gap: 58, turn: 180, scale: [0.7, 1.3] }
	},
	historia: {
		color: 'tan',
		scatter: drawings(
			[
				'<path d="M-13-14H13V-9H-13zM-9-9V10M-3-9V10M3-9V10M9-9V10M-13 10H13V15H-13z"/>',
				'<path d="M-9-15H9M-9 15H9M-7-15C-7-4 7 4 7 15M7-15C7-4-7 4-7 15M-3 10H3"/>',
				'<path d="M-4-15H4M-3-15V-9C-13-5-12 7-4 14H4C12 7 13-5 3-9V-15M-3-12C-12-13-13-6-10-3M3-12C12-13 13-6 10-3M-10 2H10"/>',
				'<path d="M-9-12H11Q15-12 15-8H7V9Q7 13 3 13H-13Q-9 13-9 9zM-4-6H2M-4 0H2M-4 6H2"/>'
			],
			15
		)
	},
	ideias: {
		color: 'blue',
		scatter: drawings([
			BULB,
			`<path d="M-9 6C-17 6-17-4-10-5-10-14 3-15 5-8 13-11 17 0 11 4 9 7 5 6 5 6z"/><circle cx="-8" cy="11" r="2.4"/><circle cx="-12" cy="16" r="1.2"/>`,
			QUESTION,
			'<path d="M0 15V-8M0-2L-12-9M-12-9L-11-3M-12-9L-6-10M0 4L12-3M12-3L6-4M12-3L11 3M0-15L-4-9M0-15L4-9M0-15V-8"/>'
		])
	},
	infancia: {
		color: 'blue',
		scatter: drawings([
			'<path d="M0-16L10-4 0 9-10-4zM0-16V9M-10-4H10M0 9Q6 12 1 15T3 20"/>',
			'<path d="M-3-14H3V-9H-3zM-12-5Q-12-9 0-9T12-5Q10 6 0 14-10 6-12-5zM-11-2H11"/>',
			'<path d="M0-15A10 11 0 0 1 0 7 10 11 0 0 1 0-15zM-3 7H3M0 7Q-5 12 0 15T0 20"/>',
			'<path d="M-12-6H12V12H-12zM-8-6V-11H-2V-6M2-6V-11H8V-6"/>',
			'<path d="M-15 3L15-11 5 12-2 5zM-2 5L15-11M-2 5V13L2 9"/>'
		])
	},
	letras: {
		color: 'lilac',
		scatter: drawings([
			`<path d="M-13 7V-1Q-13-9-5-10V-6Q-8-5-8-1H-4V7zM3 7V-1Q3-9 11-10V-6Q8-5 8-1H12V7z" ${FILL}/>`,
			'<path d="M-11 13L0-13 11 13M-7 4H7"/>',
			'<path d="M9-8C3-15-10-12-10-1S3 12 9 6M0 9Q5 14-2 16"/>',
			'<path d="M0-6C-4-10-11-10-15-8V10C-11 8-4 8 0 12 4 8 11 8 15 10V-8C11-10 4-10 0-6zM0-6V12"/>',
			QUESTION
		])
	},
	mapa: {
		color: 'blue',
		scatter: drawings([
			'<path d="M0 15C-6 6-11 2-11-5A11 11 0 0 1 11-5C11 2 6 6 0 15z"/><circle cy="-5" r="4"/>',
			`<circle r="14"/><path d="M5-9L3 3-5 9-3-3z" ${FILL}/>`,
			'<path d="M-17 11L-5-11 2 2 6-4 17 11zM-8-5L-5-2-2-5"/>',
			'<circle r="13"/><path d="M-13 0H13M0-13C-8-5-8 5 0 13M0-13C8-5 8 5 0 13"/>',
			'<path d="M-15 5Q-10-1-5 5T5 5 15 5M-11-3Q-6-9-1-3T9-3"/>'
		])
	},
	memes: {
		color: 'lime',
		scatter: drawings([
			'<path d="M-8-14L10 3H2L6 12 1 14-3 5-8 10z"/>',
			'<path d="M-6-13L-9 13M7-13L4 13M-13-5H12M-14 5H11"/>',
			`<path d="M-15-11H15V7H1L-7 14V7H-15z"/><circle cx="-6" cy="-2" r="1.8" ${FILL}/><circle r="1.8" cy="-2" ${FILL}/><circle cx="6" cy="-2" r="1.8" ${FILL}/>`,
			`<path d="M-9-12H-3V-9H3V-12H9V-9H12V-1H9V3H6V6H3V9H-3V6H-6V3H-9V-1H-12V-9H-9z" ${FILL}/>`,
			'<path d="M-13-1H-7V13H-13zM-7 0L0-13C5-13 5-9 3-3H11Q14-3 13 1L10 10Q9 13 6 13H-7"/>'
		])
	},
	musica: {
		color: 'pink',
		scatter: drawings(
			[
				`<ellipse cx="-5" cy="10" rx="6" ry="4.6" transform="rotate(-20 -5 10)" ${FILL}/><path d="M0 9V-14Q3-7 10-5"/>`,
				`<ellipse cx="-9" cy="10" rx="5.4" ry="4.2" transform="rotate(-20 -9 10)" ${FILL}/><ellipse cx="8" cy="7" rx="5.4" ry="4.2" transform="rotate(-20 8 7)" ${FILL}/><path d="M-4.5 9V-10L12.5-14V6M-4.5-5L12.5-9"/>`,
				`<circle r="14"/><circle r="8.5"/><circle r="3" ${FILL}/>`,
				'<path d="M-7-8A7 7 0 0 1 7-8V0A7 7 0 0 1-7 0zM-11-1Q-11 10 0 10T11-1M0 10V16M-5 16H5"/>'
			],
			25,
			46
		)
	},
	personagens: {
		color: 'lime',
		scatter: drawings([
			'<path d="M0-16L4-8 12-13 10-4 17-1 10 4 13 13 4 9 0 16-4 9-13 13-10 4-17-1-10-4-12-13-4-8z"/>',
			`<path d="M-16-6Q-8-9 0-4 8-9 16-6 16 8 7 7 2 6 0 2-2 6-7 7-16 8-16-6z"/><path d="M-10-1Q-7-3-4 0-7 3-10-1zM10-1Q7-3 4 0 7 3 10-1z" ${FILL}/>`,
			BOLT,
			'<path d="M-13-13H13V0C13 9 5 13 0 16-5 13-13 9-13 0zM0-8L2-3H7L3 0 5 6 0 3-5 6-3 0-7-3H-2z"/>'
		])
	},
	pessoas: {
		color: 'cyan',
		scatter: drawings([
			`${FACE}${EYES}<path d="M-7 3Q0 11 7 3"/>`,
			`${FACE}<circle cx="-5" cy="-4" r="2" ${FILL}/><path d="M2-4H8M-6 4Q1 9 7 3"/>`,
			`${FACE}${EYES}<circle cy="6" r="3.4"/>`,
			`${FACE}${EYES}<path d="M-6 6H6"/>`,
			`${FACE}<path d="M-9-5H9M-8-5Q-8 1-4 1T-1-5M1-5Q1 1 5 1T8-5" ${FILL}/><path d="M-9-5H9M-4 7Q2 9 6 5"/>`
		])
	},
	propaganda: { color: 'yellow', base: rays() },
	role: {
		color: 'pink',
		scatter: {
			motifs: ['#FFC900', '#7FDBEA', '#fff', '#B8F28B', '#90A8ED'].flatMap((c) => [
				`<path d="M-6-3H6V3H-6z" fill="${c}" stroke-width="1.6"/>`,
				`<circle r="4" fill="${c}" stroke-width="1.6"/>`,
				`<path d="M-11 0Q-7-8-3 0T5 0 12-2" stroke-width="6.4"/><path d="M-11 0Q-7-8-3 0T5 0 12-2" stroke="${c}" stroke-width="3.4"/>`
			]),
			gap: 27,
			turn: 180,
			scale: [0.7, 1.2],
			opacity: 1
		}
	},
	tv: {
		color: 'cyan',
		scatter: drawings([
			`<path d="M-15-7H15V13H-15zM-7-15L0-7 7-15M-11-3H6V9H-11z"/><circle cx="10.5" r="1.7" ${FILL}/><circle cx="10.5" cy="6" r="1.7" ${FILL}/>`,
			'<path d="M-6-15H6V15H-6zM-2-3H2M-2 2H2M-2 7H2"/><circle cy="-9" r="2.4"/>',
			'<path d="M-16 4L-10-7-4 8 2-9 8 7 12-3 16 1"/>',
			'<path d="M-9-12L12 0-9 12z"/>'
		])
	}
};

/** Tentativas de encaixar um desenho: com elas a cena fica cheia sem encostar um no outro. */
const TRIES = 5000;

const round = (value: number) => Math.round(value * 100) / 100;

function scatterMotifs({ motifs, gap, turn, scale, opacity = WATERMARK }: Scatter, rng: Rng): string {
	const placed: { x: number; y: number }[] = [];
	let out = '';
	for (let i = 0; i < TRIES; i++) {
		const x = rng() * SCENE_WIDTH;
		const y = rng() * SCENE_HEIGHT;
		if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < gap)) continue;
		placed.push({ x, y });
		const motif = Math.floor(rng() * motifs.length);
		const angle = round((rng() * 2 - 1) * turn);
		const size = round(scale[0] + rng() * (scale[1] - scale[0]));
		out += `<use href="#m${motif}" transform="translate(${round(x)} ${round(y)}) rotate(${angle}) scale(${size})"/>`;
	}
	const defs = motifs.map((motif, i) => `<g id="m${i}">${motif}</g>`).join('');
	return `<defs>${defs}</defs><g opacity="${opacity}" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
}

export function backgroundSvg(theme: CategoryTheme): string {
	const { base = '', scatter } = BACKGROUNDS[theme];
	// Semente pelo nome do tema: cada um com seu sorteio, sempre o mesmo.
	const seed = [...theme].reduce((sum, char) => Math.imul(sum, 31) + char.charCodeAt(0), 7);
	const drawn = scatter ? scatterMotifs(scatter, createSeededRng(seed)) : '';
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}">${base}${drawn}</svg>`;
}

const images = new Map<CategoryTheme, string>();

/** Valor pronto para `background-image`. Montado na primeira vez que o tema aparece. */
export function backgroundImage(theme: CategoryTheme): string {
	let image = images.get(theme);
	if (image === undefined) {
		image = `url("data:image/svg+xml,${encodeURIComponent(backgroundSvg(theme))}")`;
		images.set(theme, image);
	}
	return image;
}
