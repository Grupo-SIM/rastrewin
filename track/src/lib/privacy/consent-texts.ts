import { z } from "zod";

/*
 * Textos do banner de consentimento (LGPD). Estes são o PADRÃO: o painel (Configurações › Privacidade)
 * pode trocar qualquer campo, e o que ficar em branco volta para cá.
 *
 * Revisados e aprovados pelo jurídico sem mudanças (registro em 20/11/2026). Mudou um texto aqui ou no painel?
 * Passe pelo jurídico de novo.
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

/** Junta os textos salvos no painel com o padrão (campo vazio ou ausente = padrão). */
export function resolveConsentTexts(saved: unknown): ConsentTexts {
	const parsed = consentTextsSchema.partial().safeParse(saved ?? {});
	const custom = parsed.success ? parsed.data : {};
	const out = { ...DEFAULT_CONSENT_TEXTS };
	for (const key of Object.keys(out) as (keyof ConsentTexts)[]) {
		const value = custom[key];
		if (value) out[key] = value;
	}
	return out;
}
