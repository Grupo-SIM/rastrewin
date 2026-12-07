import type { PrivacyMode } from "@/lib/privacy/mode";

/*
 * Venda → Meta/GA4 (LGPD), conforme o modo de privacidade do painel (plano 0011).
 * Regra pura: process.ts grava o resultado em purchases.marketing_consent e deliver.ts só envia com true
 * (e ainda confere a revogação de AGORA no visitante).
 */

interface SaleVisitor {
	consentMarketing: boolean | null;
	marketingBasis?: string | null;
}

/**
 * A venda pode ir à Meta e ao GA4?
 * - recusa no cadastro (`tracking.consent = rejected`) ou titular que pediu exclusão: nunca;
 * - modo com aviso: só com o aceite do visitante ligado;
 * - modo sem aviso (legítimo interesse): visitante ligado que não recusou, ou venda sem visitante (D2:
 *   comprou sem o script ter rodado, com os dados do checkout em hash).
 */
export function saleMarketingAllowed(input: {
	mode: PrivacyMode;
	rejected: boolean;
	erased: boolean;
	visitor: SaleVisitor | null;
}): boolean {
	if (input.rejected || input.erased) return false;
	if (input.mode === "consent") return input.visitor?.consentMarketing === true;
	return input.visitor ? input.visitor.consentMarketing !== false : true;
}

/**
 * Consentimento de verdade para o GA4: o visitante ligado aceitou o aviso (antes da 0018 a base ficava
 * nula, e só existia o aceite). Sem isso a venda foi pelo legítimo interesse, e o MP não declara
 * `consent: GRANTED`, que afirmaria um consentimento que não existiu.
 */
export function saleHasConsent(visitor: SaleVisitor | null | undefined): boolean {
	return visitor?.consentMarketing === true && visitor.marketingBasis !== "legitimate_interest";
}
