import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { fade, fly, slide } from 'svelte/transition';

/** Duração respeitando a preferência do sistema por menos movimento (0 = sem animação). */
export function ms(duration: number): number {
	return prefersReducedMotion.current ? 0 : duration;
}

/** Entrada de uma tela inteira. Use com `in:screenIn` dentro de um `.stage`. */
export function screenIn(node: Element) {
	return fly(node, { y: 16, duration: ms(220), delay: ms(100), easing: cubicOut });
}

/** Saída de uma tela inteira. Use com `out:screenOut` dentro de um `.stage`. */
export function screenOut(node: Element) {
	return fade(node, { duration: ms(150) });
}

/** Itens de lista entrando/saindo (ex.: jogadores no setup). */
export function listItem(node: Element) {
	return slide(node, { duration: ms(180), easing: cubicOut });
}
