import { z } from "zod";
import { AFFILIATE_CODE, TRCK_ID } from "@/lib/tracking/schemas";

/*
 * Contrato do webhook "Central de produtos digitais — API de vendas" do SimIntPay
 * (Grupo-SIM/simintpay: docs/central-sales-api.md e platform-sales-events.service.ts).
 * Valores em CENTAVOS; sem campo de moeda; sem CPF.
 */

export const SALES_EVENTS = [
	"purchase_approved",
	"purchase_refunded",
	"chargeback",
	"refund_requested",
	"card_declined",
	"pix_generated",
	"pix_expired",
] as const;
export type SalesEventType = (typeof SALES_EVENTS)[number];

/**
 * Texto auxiliar da venda: longo demais é cortado e de outro tipo vira vazio. Um nome comprido não pode
 * recusar a venda inteira (o backend não tenta de novo um 400). Sem o caractere nulo, que o Postgres recusa.
 */
const loose = z
	.string()
	.nullish()
	.catch(null)
	.transform(v => v?.replaceAll("\0", "").trim() || null);
const optStr = (max: number) => loose.transform(v => (v ? v.slice(0, max) : null));
/** E-mail cortado seria o de outra pessoa: longo demais vira vazio. */
const optEmail = loose.transform(v => (v && v.length <= 254 ? v : null));

/**
 * Afiliado da venda, decidido pela SimIntPay (quem recebe e quanto): código, comissão em centavos e nome
 * para exibir (sem e-mail nem valores de terceiros). Um campo malformado não derruba a venda: o
 * afiliado é ignorado (vale a reserva `tracking.aff`, sem comissão).
 */
const affiliateSchema = z
	.object({
		code: z.string().trim().regex(AFFILIATE_CODE),
		commissionCents: z.number().nonnegative().max(1e11),
		name: optStr(100),
	})
	.nullish()
	.catch(null);

export const salesEventSchema = z
	.object({
		affiliate: affiliateSchema,
		amountCents: z.number().nonnegative().max(1e11),
		customerEmail: optEmail,
		customerName: optStr(200),
		event: z.enum(SALES_EVENTS),
		eventId: z.string().min(8).max(128),
		items: z
			.array(
				z
					.object({
						offerId: optStr(128),
						tipo: optStr(40),
						titulo: optStr(300),
						valor: z.number().nonnegative().max(1e9).nullish().catch(null),
					})
					.passthrough(),
			)
			.max(50)
			.nullish(),
		linkId: optStr(128),
		netAmountCents: z.number().nonnegative().max(1e11).nullish().catch(null),
		occurredAt: z.iso.datetime({ offset: true }),
		orderId: z.string().min(1).max(128),
		paymentMethod: optStr(40),
		phone: optStr(40),
		/** Enviado pelo backend do rastrewin: plano do cadastro (basico, pro, vip), id do item principal. */
		plan: z
			.string()
			.regex(/^[a-z0-9_-]{1,40}$/)
			.nullish()
			.catch(null),
		/** Enviado pelo backend do rastrewin: recompra de quem já tinha pago (não vai à Meta/GA4). */
		renewal: z.boolean().nullish(),
		/** Só texto de até 500; o resto sai (o `consent` e o `src` continuam valendo). */
		tracking: z
			.record(z.string(), z.unknown())
			.nullish()
			.catch(null)
			.transform(t =>
				t
					? Object.fromEntries(
							Object.entries(t).flatMap(([k, v]): [string, string][] =>
								typeof v === "string" && v.length <= 500 ? [[k, v.replaceAll("\0", "")]] : [],
							),
						)
					: null,
			),
	})
	.passthrough();
export type SalesEvent = z.infer<typeof salesEventSchema>;

export type PurchaseStatus =
	"approved" | "refunded" | "chargeback" | "refund_requested" | "declined" | "pending" | "expired";

export function mapStatus(event: SalesEventType): PurchaseStatus {
	switch (event) {
		case "purchase_approved":
			return "approved";
		case "purchase_refunded":
			return "refunded";
		case "chargeback":
			return "chargeback";
		case "refund_requested":
			return "refund_requested";
		case "card_declined":
			return "declined";
		case "pix_generated":
			return "pending";
		case "pix_expired":
			return "expired";
	}
}

/** Precedência: um evento atrasado nunca "desfaz" um estado mais avançado (ex.: reembolso). */
export function statusRank(status: string): number {
	if (status === "refunded" || status === "chargeback") return 3;
	if (status === "approved" || status === "refund_requested") return 2;
	return 1;
}

/** `late`: o aviso é mais velho que outro já processado do pedido; no mesmo nível, fica o que estava. */
export function nextStatus(
	current: string | null | undefined,
	incoming: PurchaseStatus,
	late = false,
): string {
	if (!current) return incoming;
	if (late && statusRank(incoming) === statusRank(current)) return current;
	return statusRank(incoming) >= statusRank(current) ? incoming : current;
}

/**
 * Depois que a venda foi aprovada, só uma NOVA aprovação pode mudar seus dados (valor, produto, UTMs,
 * visitante). Os demais eventos (reembolso, chargeback, pedido de reembolso, PIX...) mudam apenas o
 * status e a data do reembolso: o valor que eles trazem não regrava a receita, e o tracking que o
 * backend anexa a eles (o do cadastro, possivelmente mais novo) não troca a origem da venda.
 */
export function postApprovalOnly(existingApprovedAt: Date | null | undefined, incoming: PurchaseStatus) {
	return !!existingApprovedAt && incoming !== "approved";
}

/**
 * Renovação ou compra nova. Antes da aprovação, o flag só liga (Pix gerado com renovação → aprovado). Depois
 * da aprovação, fica como estava: uma reentrega atrasada do mesmo pedido (que pode chegar dizendo "renovação"
 * porque o cliente já renovou) não tira a venda das métricas de aquisição.
 */
export function nextRenewalFlag(
	existingApprovedAt: Date | null | undefined,
	existingIsRenewal: boolean,
	incomingIsRenewal: boolean,
) {
	return existingApprovedAt ? existingIsRenewal : existingIsRenewal || incomingIsRenewal;
}

/** Venda válida para enviar Purchase (aprovada ou em mediação). */
export function isSaleActive(status: string) {
	return status === "approved" || status === "refund_requested";
}

export function isRefunded(status: string) {
	return status === "refunded" || status === "chargeback";
}

/** A Meta aceita event_time de até 7 dias atrás. */
export const META_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

/**
 * Avisos do SimIntPay que viram AddPaymentInfo na Meta: a pessoa chegou a informar o pagamento.
 * O SimIntPay não avisa "cartão informado": o cartão aprovado de primeira só manda purchase_approved,
 * então a aprovação também gera o AddPaymentInfo quando o pedido ainda não teve um (o id
 * addpaymentinfo_<pedido> garante um por pedido). Isso cobre também o Pix cujo pix_generated chega
 * depois da aprovação.
 */
export const ADD_PAYMENT_INFO_EVENTS: readonly SalesEventType[] = [
	"pix_generated",
	"card_declined",
	"purchase_approved",
];

/**
 * Evento próprio de cada etapa de pagamento, enviado além do AddPaymentInfo: a Meta descarta o
 * `payment_method` (só guarda os parâmetros padrão de comércio), então os públicos "Pix gerado sem
 * compra" e "Cartão recusado sem compra" separam pelo NOME do evento. A aprovação não tem um: quem
 * pagou já é Purchase. Mesmas regras de envio do AddPaymentInfo (addPaymentInfoSkipReason).
 */
export type PaymentStepEvent = "PixGerado" | "CartaoRecusado";

export function paymentStepEvent(event: SalesEventType): PaymentStepEvent | null {
	if (event === "pix_generated") return "PixGerado";
	if (event === "card_declined") return "CartaoRecusado";
	return null;
}

/**
 * Motivo para NÃO enviar AddPaymentInfo (null = envia). Uma vez por pedido, decidido depois de gravar
 * o aviso: status já com a precedência aplicada (pedido aprovado ou reembolsado não volta a "pendente").
 * Na aprovação, a venda precisa estar ativa; nos outros avisos, o pedido ainda não pode estar aprovado.
 */
export function addPaymentInfoSkipReason(input: {
	event: SalesEventType;
	status: string;
	isRenewal: boolean;
	marketingConsent: boolean | null;
	trckUserId: string | null;
	occurredAt: Date;
	now?: Date;
}): string | null {
	if (!ADD_PAYMENT_INFO_EVENTS.includes(input.event)) return "não é Pix gerado nem cartão recusado";
	if (input.isRenewal) return "renovação";
	if (input.event === "purchase_approved") {
		if (!isSaleActive(input.status)) return "venda não está ativa";
	} else if (input.status !== "pending" && input.status !== "declined") {
		return "pedido já aprovado ou encerrado";
	}
	// LGPD: só com aceite de marketing do visitante ligado à venda (o evento precisa do visitante).
	if (input.marketingConsent !== true || !input.trckUserId) return "sem consentimento";
	if ((input.now ?? new Date()).getTime() - input.occurredAt.getTime() > META_MAX_AGE_MS)
		return "fora do prazo";
	return null;
}

/**
 * Meio de pagamento do AddPaymentInfo para a Meta (`custom_data.payment_method`), a partir do que o
 * SimIntPay informa no aviso: `pix` ou `credit_card`. Outro meio ou sem meio: o campo não é enviado.
 * A Meta descarta esse parâmetro (visto em 29/11/2026); os públicos usam os eventos de
 * paymentStepEvent. Fica no payload do painel como registro do meio.
 */
const META_PAYMENT_METHODS: Record<string, "pix" | "credit_card"> = {
	CREDIT_CARD: "credit_card",
	PIX: "pix",
};

export function metaPaymentMethod(method: string | null | undefined): "pix" | "credit_card" | null {
	return META_PAYMENT_METHODS[method?.trim().toUpperCase() ?? ""] ?? null;
}

const FB_COOKIE = /^fb\.\d\.\d{10,13}\.[\w.-]+$/;

export interface PurchaseAffiliate {
	code: string;
	/** Reais com 2 casas; nulo quando o evento não traz comissão (reserva `tracking.aff`). */
	commission: string | null;
	name: string | null;
}

/**
 * Afiliado da venda. Fonte da verdade: `affiliate` do evento da SimIntPay. `tracking.aff` só serve de
 * reserva quando o evento não traz o campo e NUNCA define comissão.
 */
export function affiliateOf(p: SalesEvent): { authoritative: boolean; value: PurchaseAffiliate } | null {
	if (p.affiliate)
		return {
			authoritative: true,
			value: {
				code: p.affiliate.code,
				commission: (Math.round(p.affiliate.commissionCents) / 100).toFixed(2),
				name: p.affiliate.name,
			},
		};
	const aff = p.tracking?.aff?.trim();
	if (aff && AFFILIATE_CODE.test(aff))
		return { authoritative: false, value: { code: aff, commission: null, name: null } };
	return null;
}

export interface PurchaseItem {
	id: string;
	name: string;
	price: number;
	type: string | null;
}

/** Campos da compra derivados do payload (sem consulta ao banco). */
export function toPurchaseFields(p: SalesEvent) {
	const tracking = p.tracking ?? {};
	const pick = (k: string) => (tracking[k]?.trim() ? tracking[k].trim().slice(0, 500) : null);
	const principal = (p.items ?? []).find(it => it.tipo === "PRINCIPAL") ?? p.items?.[0];
	// O plano do cadastro (basico, pro, vip), repassado pelo backend, é o id do item principal: o mesmo
	// content_id do InitiateCheckout do site, para a Meta e o GA4 ligarem o funil ao mesmo produto.
	const plan = p.plan ?? null;
	const items: PurchaseItem[] = (p.items ?? []).map((it, i) => ({
		id:
			(plan && it === principal ? plan : null) ??
			it.offerId ??
			it.titulo ??
			`${p.linkId ?? "item"}-${i + 1}`,
		name: it.titulo ?? "Produto",
		price: it.valor ?? 0,
		type: it.tipo ?? null,
	}));
	if (!items.length && plan)
		items.push({ id: plan, name: "Produto", price: Math.round(p.amountCents) / 100, type: null });
	const src = pick("src");
	const utm = {
		utmCampaign: pick("utm_campaign"),
		utmContent: pick("utm_content"),
		utmMedium: pick("utm_medium"),
		utmSource: pick("utm_source"),
		utmTerm: pick("utm_term"),
	};
	// LGPD: recusa do banner na visita da compra, informada pelo site no cadastro e repassada pelo
	// backend. Vale mais que qualquer aceite antigo encontrado pelo src, e-mail ou telefone.
	const consentRejected = pick("consent") === "rejected";
	return {
		affiliate: affiliateOf(p),
		consentRejected,
		fbc: !consentRejected && pick("fbc") && FB_COOKIE.test(pick("fbc")!) ? pick("fbc") : null,
		fbclid: consentRejected ? null : pick("fbclid"),
		fbp: !consentRejected && pick("fbp") && FB_COOKIE.test(pick("fbp")!) ? pick("fbp") : null,
		hasUtm: Object.values(utm).some(Boolean),
		isRenewal: p.renewal === true,
		items,
		netValue:
			p.netAmountCents === null || p.netAmountCents === undefined
				? null
				: (Math.round(p.netAmountCents) / 100).toFixed(2),
		occurredAt: new Date(p.occurredAt),
		paymentMethod: p.paymentMethod,
		product: principal?.titulo ?? null,
		src,
		status: mapStatus(p.event),
		transactionId: p.orderId,
		/** trck_user_id só se o src tiver o formato do nosso ID (e nunca com recusa do banner) */
		trckUserIdFromSrc: !consentRejected && src && TRCK_ID.test(src) ? src : null,
		utm,
		value: (Math.round(p.amountCents) / 100).toFixed(2),
	};
}
