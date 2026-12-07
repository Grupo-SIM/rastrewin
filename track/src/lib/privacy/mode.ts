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
