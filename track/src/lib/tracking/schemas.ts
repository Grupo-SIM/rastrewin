import { z } from "zod";
import { MARKETING_BASES } from "@/lib/privacy/mode";

/*
 * Validação das requisições PÚBLICAS de captura. Tudo opcional é limitado em tamanho.
 * Campo AUXILIAR ruim (URL, UTM, fbc/fbp, ids do GA, dados do lead) é cortado ou vira vazio: ele sozinho
 * não pode derrubar o envio inteiro (a visita, o evento e o e-mail se perderiam). O que identifica o
 * envio (ids, nome do evento, consentimento, afiliado, valor) continua rígido: inválido = recusado.
 */

export const TRCK_ID = /^[A-Za-z0-9_-]{8,64}$/;
const str = (max: number) => z.string().trim().max(max);
/** Texto auxiliar sem o caractere nulo (o Postgres recusa); vazio ou de outro tipo = null. */
const loose = z
	.string()
	.optional()
	.nullable()
	.catch(null)
	.transform(v => v?.replaceAll("\0", "").trim() || null);
/** Longo demais: corta. */
const cutStr = (max: number) => loose.transform(v => (v ? v.slice(0, max) : null));
/** Longo demais ou fora do formato: vazio (cortar um e-mail ou um id daria outro valor). */
const optStr = (max: number, format?: RegExp) =>
	loose.transform(v => (v && v.length <= max && (!format || format.test(v)) ? v : null));

const utm = {
	utm_campaign: cutStr(300),
	utm_content: cutStr(300),
	utm_medium: cutStr(200),
	utm_source: cutStr(200),
	utm_term: cutStr(300),
};

/**
 * Código do afiliado (cookie necessário _trck_aff do t.js). Inválido é recusado; o servidor só grava
 * com consentimento. O mesmo formato vale para o código que a SimIntPay devolve no evento da venda.
 */
export const AFFILIATE_CODE = /^[A-Za-z0-9_-]{3,40}$/;
const affiliateCode = z
	.string()
	.trim()
	.regex(AFFILIATE_CODE, "formato inválido")
	.optional()
	.nullable()
	.transform(v => v ?? null);

/** fbp/fbc no formato fb.<n>.<timestamp>.<valor> */
const fbCookie = optStr(500, /^fb\.\d\.\d{10,13}\.[\w.-]+$/);
const gaClientId = optStr(100, /^\d+\.\d+$/);
const gaSessionId = optStr(40, /^\d+$/);

const userData = {
	email: optStr(254),
	first_name: optStr(100),
	last_name: optStr(100),
	phone: optStr(40),
};

/**
 * Página ou site de origem. Outro protocolo (ex.: referrer `android-app://` de quem abriu o link num app)
 * vira vazio; longa demais, fica sem a query e o #.
 */
const MAX_URL = 2048;
const url = loose.transform(v => {
	if (!v || !/^https?:\/\//i.test(v)) return null;
	const fit = v.length <= MAX_URL ? v : v.replace(/[?#][\s\S]*$/, "");
	return fit.length <= MAX_URL ? fit : null;
});

/** O t.js avisa quando o navegador é controlado por programa (navigator.webdriver): é robô. */
const webdriver = { wd: z.boolean().optional() };

/** Modo teste do t.js (?rw_teste=1): o visitante vira teste (nada à Meta/GA4, fora dos relatórios). */
const testMode = { test: z.boolean().optional() };

/**
 * Versão do consentimento de marketing aceita pela pessoa (LGPD). O t.js só manda identify, event e
 * video depois do aceite e sempre com este campo; sem ele (t.js antigo em cache) o servidor ignora.
 */
const CONSENT_VERSION = z.string().trim().min(1).max(20);
/**
 * `basis`: base legal do envio (plano 0011). Ausente = t.js de antes dele, que só envia com aceite. Rígido:
 * valor fora da lista recusa o envio. A rota confere com o modo do painel (`captureBasis`).
 */
const consent = { basis: z.enum(MARKETING_BASES).optional(), consent: CONSENT_VERSION.optional() };

/** POST /api/consent — escolha feita no banner. */
export const consentSchema = z
	.object({
		action: z.enum(["accept_all", "reject_all", "custom", "revoke"]),
		consent_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
		marketing: z.boolean(),
		page_url: url,
		trck_user_id: z.string().regex(TRCK_ID).optional().nullable(),
		version: CONSENT_VERSION,
		...webdriver,
	})
	.refine(
		d =>
			(d.action !== "accept_all" || d.marketing) &&
			(d.action !== "reject_all" && d.action !== "revoke" ? true : !d.marketing),
		"escolha incoerente",
	)
	// Na recusa não existe visitante: o id do visitante só vai junto quando a pessoa aceita ou revoga.
	.refine(d => d.marketing || d.action === "revoke" || !d.trck_user_id, "recusa não leva visitante");
export type ConsentInput = z.infer<typeof consentSchema>;

export const identifySchema = z.object({
	aff: affiliateCode,
	fbc: fbCookie,
	fbp: fbCookie,
	ga_client_id: gaClientId,
	ga_session_id: gaSessionId,
	landing_url: url,
	pixel_id: optStr(25, /^\d+$/),
	referrer: url,
	trck_user_id: z.string().regex(TRCK_ID).optional().nullable(),
	...utm,
	...userData,
	...webdriver,
	...testMode,
	...consent,
});
export type IdentifyInput = z.infer<typeof identifySchema>;

/** Campos de comércio do custom_data: os parâmetros personalizados não podem sobrescrevê-los. */
const COMMERCE_KEYS = new Set([
	"content_ids",
	"content_name",
	"content_type",
	"currency",
	"num_items",
	"value",
]);

/**
 * Parâmetros dos eventos personalizados (ex.: section, percent, button, plan): até 10, chave em
 * minúsculas (a-z0-9_), valor texto curto ou número. Vão no custom_data da API de Conversões.
 */
const eventParams = z
	.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.union([str(100).min(1), z.number().finite()]))
	.refine(o => Object.keys(o).length <= 10, "no máximo 10 parâmetros")
	.refine(o => Object.keys(o).every(k => !COMMERCE_KEYS.has(k)), "parâmetro reservado")
	.optional();

export const eventSchema = z.object({
	// Mesmas UTMs e afiliado do identify: o evento pode chegar antes dele (os dois saem juntos no PageView).
	aff: affiliateCode,
	custom_data: z
		.object({
			content_ids: z.array(str(100)).max(50).optional(),
			content_name: str(300).optional(),
			content_type: z.enum(["product", "product_group"]).optional(),
			currency: z
				.string()
				.regex(/^[A-Za-z]{3}$/)
				.optional(),
			num_items: z.number().int().nonnegative().max(10_000).optional(),
			value: z.number().finite().nonnegative().max(1e9).optional(),
		})
		.strict()
		.optional(),
	event_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
	event_name: z
		.string()
		.regex(/^[A-Za-z][A-Za-z0-9_]{1,39}$/, "nome de evento inválido")
		.refine(v => v.toLowerCase() !== "purchase", "Purchase só vem do webhook de vendas"),
	event_source_url: url,
	fbc: fbCookie,
	fbp: fbCookie,
	ga_client_id: gaClientId,
	ga_session_id: gaSessionId,
	params: eventParams,
	trck_user_id: z.string().regex(TRCK_ID),
	user_data: z.object(userData).optional(),
	...utm,
	...webdriver,
	...testMode,
	...consent,
});
export type EventInput = z.infer<typeof eventSchema>;

/** Segundos de vídeo: até 6 h (o t.js já arredonda e limita). */
const videoSeconds = z.number().finite().nonnegative().max(21_600);

/** POST /api/video — progresso de um play (comando trck('video') do site). */
export const videoSchema = z.object({
	/** Segundo em que o site libera o botão (CTA). Opcional. */
	cta: videoSeconds.optional(),
	duration: videoSeconds,
	ended: z.boolean().optional().default(false),
	page_url: url,
	position: videoSeconds,
	title: cutStr(300),
	trck_user_id: z.string().regex(TRCK_ID),
	video_id: z.string().regex(/^[a-z]{2,20}:[A-Za-z0-9_-]{1,64}$/, "id de vídeo inválido"),
	view_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
	watched: videoSeconds,
	...webdriver,
	...testMode,
	...consent,
});
export type VideoInput = z.infer<typeof videoSchema>;
