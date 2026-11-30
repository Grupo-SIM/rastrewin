import type { AccountState } from "@/lib/campaigns/structure";

/*
 * Filtro "Conta de anúncios" (?conta=): constantes e regras puras que a tela (client) e a consulta
 * (servidor) compartilham. A regra SQL fica em `adAccounts` (context.ts).
 *
 * Duas situações INDEPENDENTES, nunca chamadas só de "inativa":
 *   - no painel (chave em Configurações): decide se o painel consulta o gasto da conta;
 *   - na Meta (portfólio): decide se a conta veicula anúncios.
 * Nenhuma das duas muda visitas, eventos, plays e vendas.
 */

/** Valor de `?conta=` para "Sem conta identificada" (orgânico, direto, UTM sem ID conhecido). */
export const NO_AD_ACCOUNT = "~sem";

/** Formato do ID da conta (igual ao CHECK de meta_ad_accounts). */
const AD_ACCOUNT_PARAM = /^[0-9]{5,25}$/;

/** `?conta=` tem um formato que o filtro entende (a conta ainda precisa estar cadastrada). */
export const isAdAccountParam = (v: string | null | undefined): v is string =>
	!!v && (v === NO_AD_ACCOUNT || AD_ACCOUNT_PARAM.test(v));

export interface AdAccountOption {
	adAccountId: string;
	label: string;
	/** Ligada no painel. */
	on: boolean;
	/** Situação na Meta que impede a entrega (null = pode entregar, ou não se sabe). */
	meta: AccountState | null;
}

/** Conta escolhida na URL: só com 2 ou mais contas cadastradas; valor desconhecido = sem filtro. */
export function selectedAdAccount(raw: string | null, options: AdAccountOption[]): string | null {
	if (options.length < 2 || !isAdAccountParam(raw)) return null;
	return raw === NO_AD_ACCOUNT || options.some(o => o.adAccountId === raw) ? raw : null;
}

/**
 * Situação ao lado do nome da conta. Desligada no painel vence: sem consultar a conta, o que se sabia
 * dela na Meta pode estar velho.
 */
export function adAccountNote(o: Pick<AdAccountOption, "on" | "meta">): string | null {
	if (!o.on) return "desligada no painel";
	return o.meta ? `${o.meta} na Meta` : null;
}

/** Contas sem ressalva primeiro; dentro de cada grupo, a ordem de cadastro (como veio). */
export function sortAdAccounts(list: AdAccountOption[]): AdAccountOption[] {
	const rank = (o: AdAccountOption) => (!o.on ? 2 : o.meta ? 1 : 0);
	return [...list].sort((a, b) => rank(a) - rank(b));
}
