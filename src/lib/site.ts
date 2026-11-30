export const SITE_NAME = 'rodada';
export const SITE_DESCRIPTION =
	'Mini games pra jogar com a galera passando o celular. Sem cadastro, é só mandar o link.';

/** Título da aba: "Página · Site" (ou só o nome do site). */
export function pageTitle(page?: string): string {
	return page ? `${page} · ${SITE_NAME}` : SITE_NAME;
}
