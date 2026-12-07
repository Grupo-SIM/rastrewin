/*
 * Modo de privacidade (plano 0011), escolhido em Configurações › Privacidade:
 * - `consent`: o t.js mostra o aviso e só rastreia depois do aceite (padrão);
 * - `legitimate_interest`: rastreia sem aviso quem não recusou; a recusa fica no link do rodapé.
 * Quem recusou (cookie `_trck_consent` com `m: false`) nunca é rastreado, em nenhum dos modos.
 */

export const PRIVACY_MODES = ["consent", "legitimate_interest"] as const;
export type PrivacyMode = (typeof PRIVACY_MODES)[number];

/** Valor do banco → modo. Qualquer coisa inesperada vira `consent`, o modo mais restritivo. */
export function toPrivacyMode(value: unknown): PrivacyMode {
	return value === "legitimate_interest" ? "legitimate_interest" : "consent";
}

/** Base legal de cada visitante rastreado (`visitors.marketing_basis`) e de cada envio do t.js (`basis`). */
export const MARKETING_BASES = ["consent", "legitimate_interest"] as const;
export type MarketingBasis = (typeof MARKETING_BASES)[number];

/**
 * Base legal de um envio de captura (identify, event, video), ou null quando ele não pode ser gravado:
 * - sem `consent` (versão do texto): t.js antigo em cache ou rastreio desligado;
 * - sem `basis`: t.js de antes do plano 0011, que só envia depois do aceite → consentimento;
 * - `legitimate_interest` com o painel no modo com aviso (a chave foi desligada): não vale mais.
 */
export function captureBasis(
	input: { consent?: string | null; basis?: MarketingBasis | null },
	mode: PrivacyMode,
): MarketingBasis | null {
	if (!input.consent) return null;
	const basis = input.basis ?? "consent";
	return basis === "legitimate_interest" && mode !== "legitimate_interest" ? null : basis;
}
