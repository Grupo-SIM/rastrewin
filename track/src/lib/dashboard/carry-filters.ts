import { isAdAccountParam } from "./ad-account";

/**
 * Filtros que seguem ao trocar de aba pelo menu: a conta de anúncios e o período. Os demais (afiliado,
 * busca, tipo, envio, status, vídeo, página) são de cada aba e ficam para trás.
 */
export function carryFilters(href: string, params: { get(name: string): string | null }): string {
	const next = new URLSearchParams();
	const conta = params.get("conta");
	if (isAdAccountParam(conta)) next.set("conta", conta);
	const periodo = params.get("periodo");
	if (periodo) {
		next.set("periodo", periodo);
		// Datas só valem no período personalizado.
		if (periodo === "custom")
			for (const key of ["de", "ate"]) {
				const value = params.get(key);
				if (value) next.set(key, value);
			}
	}
	const qs = next.toString();
	return qs ? `${href}?${qs}` : href;
}
