import { z } from "zod";
import type { PrivacyMode } from "./mode";

/*
 * Textos do banner de consentimento (LGPD). Estes são o PADRÃO de cada modo de privacidade: o painel
 * (Configurações › Privacidade) pode trocar qualquer campo, e o que ficar em branco volta para cá.
 * Os textos trocados ficam guardados POR MODO em `settings.consent_texts` ({ consent: {...},
 * legitimate_interest: {...} }, plano 0012): trocar de modo nunca mistura os textos de um com os do outro.
 *
 * Modo com aviso: aprovados pelo jurídico sem mudanças (registro em 20/11/2026). Modo sem aviso: aprovados em
 * 07/12/2026 (docs/politica-legitimo-interesse-rascunho.md). Mudou um texto aqui ou no painel? Passe pelo
 * jurídico de novo.
 * Regras que a base segue (orientação da ANPD sobre cookies):
 * - dizer em linguagem simples o que é coletado, para quê e com quem é compartilhado;
 * - recusar precisa ser tão fácil quanto aceitar (botões com o mesmo destaque, na primeira tela);
 * - nada de marketing antes do aceite; a pessoa pode mudar de ideia a qualquer momento.
 */

const text = (max: number) => z.string().trim().max(max, `Use até ${max} caracteres.`);

export const consentTextsSchema = z.object({
	accept: text(40),
	body: text(600),
	marketingDescription: text(600),
	marketingTitle: text(80),
	necessaryDescription: text(400),
	necessaryTitle: text(80),
	policyLink: text(60),
	preferences: text(40),
	readMore: text(40),
	reject: text(40),
	save: text(40),
	summary: text(120),
	title: text(80),
});
export type ConsentTexts = z.infer<typeof consentTextsSchema>;

export const DEFAULT_CONSENT_TEXTS: ConsentTexts = {
	accept: "Aceitar todos",
	body: "Usamos cookies próprios, da Meta (Facebook e Instagram) e do Google para medir de onde vêm as visitas e as compras e melhorar nossos anúncios. Eles só são ativados se você aceitar. Você pode mudar sua escolha a qualquer momento.",
	marketingDescription:
		"Identificador aleatório do visitante, origem da visita (campanha e clique no anúncio), páginas vistas e progresso do vídeo, Pixel da Meta e Google Analytics. Quando você se cadastra ou compra, e-mail, telefone e nome vão à Meta somente embaralhados (hash).",
	marketingTitle: "Marketing e medição",
	necessaryDescription:
		"Guardam só a sua escolha sobre cookies, para não perguntar de novo. Não identificam você e não podem ser desligados.",
	necessaryTitle: "Necessários",
	policyLink: "Política de privacidade",
	preferences: "Preferências",
	readMore: "Ler mais",
	reject: "Recusar",
	save: "Salvar escolha",
	// Resumo da barra fina (data-banner="bar"). O texto completo (body) fica em "Ler mais": mudou um, confira o outro.
	summary: "Cookies nossos, da Meta e do Google, para medir e anunciar, só se você aceitar.",
	title: "Sua privacidade",
};

/**
 * Modo sem aviso (legítimo interesse): o cartão só abre pelo link do rodapé, já com "Marketing e medição"
 * ligado. O resumo da barra fina não aparece nesse modo.
 */
export const LEGITIMATE_INTEREST_TEXTS: ConsentTexts = {
	...DEFAULT_CONSENT_TEXTS,
	accept: "Manter ligado",
	body: "Usamos cookies próprios, da Meta (Facebook e Instagram) e do Google para medir de onde vêm as visitas e as compras e melhorar nossos anúncios, com base no nosso legítimo interesse. Você pode desligar quando quiser, e o site funciona do mesmo jeito.",
	reject: "Desligar tudo",
};

/** Textos padrão do modo. */
export function defaultConsentTexts(mode: PrivacyMode): ConsentTexts {
	return mode === "legitimate_interest" ? LEGITIMATE_INTEREST_TEXTS : DEFAULT_CONSENT_TEXTS;
}

/** Textos trocados no painel para o modo (só os campos válidos e não vazios). */
export function savedConsentTexts(saved: unknown, mode: PrivacyMode): Partial<ConsentTexts> {
	const own = saved && typeof saved === "object" ? (saved as Record<string, unknown>)[mode] : undefined;
	const parsed = consentTextsSchema.partial().safeParse(own ?? {});
	if (!parsed.success) return {};
	return Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v)) as Partial<ConsentTexts>;
}

/** Textos do modo: os trocados no painel por cima do padrão (campo vazio ou ausente = padrão). */
export function resolveConsentTexts(saved: unknown, mode: PrivacyMode): ConsentTexts {
	return { ...defaultConsentTexts(mode), ...savedConsentTexts(saved, mode) };
}

/**
 * Novo valor de `settings.consent_texts` ao salvar os textos de um modo: troca só os desse modo e mantém os
 * do outro. Campo vazio ou igual ao padrão do modo não é guardado (continua acompanhando o padrão).
 */
export function withModeTexts(
	saved: unknown,
	mode: PrivacyMode,
	texts: Partial<ConsentTexts>,
): Partial<Record<PrivacyMode, Partial<ConsentTexts>>> | null {
	const defaults = defaultConsentTexts(mode);
	const own = Object.fromEntries(
		Object.entries(texts).filter(([key, v]) => v && v !== defaults[key as keyof ConsentTexts]),
	) as Partial<ConsentTexts>;
	const other: PrivacyMode = mode === "consent" ? "legitimate_interest" : "consent";
	const kept = savedConsentTexts(saved, other);
	const out: Partial<Record<PrivacyMode, Partial<ConsentTexts>>> = {};
	if (Object.keys(own).length) out[mode] = own;
	if (Object.keys(kept).length) out[other] = kept;
	return Object.keys(out).length ? out : null;
}
