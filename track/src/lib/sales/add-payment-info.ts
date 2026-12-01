import "server-only";
import { eq, sql } from "drizzle-orm";
import { serviceDb } from "@/db";
import { eventsLog, purchases, visitors } from "@/db/schema";
import { safeErrorMessage } from "@/lib/errors";
import { buildEvent, sendToPixels } from "@/lib/meta/capi";
import { getRuntimeConfig, type RuntimeConfig } from "@/lib/tracking/runtime-config";
import { TEST_RESPONSE } from "@/lib/tracking/test-mode";
import { confirmedPixels, itemsOf, saleCustomData, salePerson, saleSourceUrl } from "./deliver";
import { isRetryWindow } from "./retry-schedule";
import {
	addPaymentInfoSkipReason,
	metaPaymentMethod,
	paymentStepEvent,
	type SalesEventType,
} from "./simintpay";

/*
 * AddPaymentInfo (evento padrão da Meta) quando o SimIntPay avisa "Pix gerado", "cartão recusado" ou a
 * aprovação de um pedido que ainda não teve AddPaymentInfo (cartão aprovado de primeira, ou Pix cujo
 * aviso de "gerado" chegou depois): a pessoa chegou a informar o pagamento. Sai pelo servidor (CAPI),
 * só para a Meta (não vai ao GA4), uma vez por pedido: o event_id addpaymentinfo_<pedido> é único em
 * events_log, que também mostra o evento no painel (Eventos e jornada do visitante). Mesmos dados de
 * correspondência do Purchase, mais o meio de pagamento (`payment_method`: pix ou credit_card, para os
 * públicos). Na aprovação, sai ANTES do Purchase, com horário 1 s antes dele.
 * Se a Meta não confirmar, o laço de reenvio repete com o mesmo event_id, no calendário de retry-schedule.ts
 * (só saem pelo servidor: sem o reenvio, uma falha de rede perderia o evento e o público ficaria sem ele).
 *
 * Pix gerado e cartão recusado também viram um evento próprio (PixGerado / CartaoRecusado), com as
 * mesmas regras e dados: a Meta descarta o payment_method, e os públicos separam pelo nome do evento.
 * Um por pedido e por tipo (event_id pixgerado_<pedido> / cartaorecusado_<pedido>).
 */

/** Na aprovação, o AddPaymentInfo fica 1 s antes do Purchase (a Meta vê a ordem do funil). */
const BEFORE_APPROVAL_MS = 1000;

export function deliverAddPaymentInfo(
	purchaseId: number,
	webhookEvent: SalesEventType,
	noticeAt: Date,
): Promise<string> {
	return deliverPaymentSignal(purchaseId, webhookEvent, noticeAt, "AddPaymentInfo");
}

/** PixGerado ou CartaoRecusado do aviso (nada para os outros avisos). */
export function deliverPaymentStep(
	purchaseId: number,
	webhookEvent: SalesEventType,
	noticeAt: Date,
): Promise<string> {
	const eventName = paymentStepEvent(webhookEvent);
	if (!eventName) return Promise.resolve("sem evento de etapa");
	return deliverPaymentSignal(purchaseId, webhookEvent, noticeAt, eventName);
}

async function deliverPaymentSignal(
	purchaseId: number,
	webhookEvent: SalesEventType,
	noticeAt: Date,
	eventName: string,
): Promise<string> {
	const occurredAt =
		webhookEvent === "purchase_approved" ? new Date(noticeAt.getTime() - BEFORE_APPROVAL_MS) : noticeAt;
	const db = serviceDb();
	const [p] = await db.select().from(purchases).where(eq(purchases.id, purchaseId));
	if (!p) return "venda não encontrada";
	const skip = addPaymentInfoSkipReason({
		event: webhookEvent,
		isRenewal: p.isRenewal,
		marketingConsent: p.marketingConsent,
		occurredAt,
		status: p.status,
		trckUserId: p.trckUserId,
	});
	if (skip) return skip;
	const trckUserId = p.trckUserId as string;

	const config = await getRuntimeConfig();
	const [visitor] = await db.select().from(visitors).where(eq(visitors.trckUserId, trckUserId)).limit(1);
	if (!visitor) return "visitante não encontrado";
	// LGPD: revogou entre o aviso e o envio.
	if (visitor.consentMarketing === false) return "sem consentimento";

	const eventId = `${eventName.toLowerCase()}_${p.transactionId}`;
	const eventSourceUrl = saleSourceUrl(visitor, config.allowedOrigins);
	const [row] = await db
		.insert(eventsLog)
		.values({
			createdAt: occurredAt,
			currency: p.currency,
			eventId,
			eventName,
			eventSourceUrl,
			geoCity: p.geoCity,
			geoCountry: p.geoCountry,
			geoRegion: p.geoRegion,
			ip: visitor.ip,
			payloadGa4: { skipped: "evento do servidor (webhook) só para a Meta; não vai ao GA4" },
			trckUserId,
			userAgent: visitor.userAgent,
			utmCampaign: p.utmCampaign,
			utmContent: p.utmContent,
			utmMedium: p.utmMedium,
			utmSource: p.utmSource,
			utmTerm: p.utmTerm,
			value: p.value,
		})
		.onConflictDoNothing({ target: eventsLog.eventId })
		.returning({ id: eventsLog.id });
	if (!row) return "já enviado";

	// Modo teste: o evento aparece no painel, mas não vai à Meta.
	if (visitor.isTest) {
		await db.update(eventsLog).set({ responseMeta: TEST_RESPONSE }).where(eq(eventsLog.id, row.id));
		return "teste";
	}
	if (!config.pixels.length) {
		await db
			.update(eventsLog)
			.set({ responseMeta: { skipped: "nenhum pixel ativo" } })
			.where(eq(eventsLog.id, row.id));
		return "nenhum pixel ativo";
	}
	return sendSignal(
		{ eventId, eventName, eventSourceUrl, id: row.id, occurredAt, previous: null },
		p,
		visitor,
		config,
	);
}

interface Signal {
	id: number;
	eventId: string;
	eventName: string;
	eventSourceUrl: string | null;
	occurredAt: Date;
	/** response_meta já gravada: o reenvio vai só aos pixels que ainda não confirmaram. */
	previous: unknown;
}

/** Monta e envia o evento à Meta e grava a resposta na linha dele em events_log. */
async function sendSignal(
	signal: Signal,
	p: typeof purchases.$inferSelect,
	visitor: typeof visitors.$inferSelect,
	config: RuntimeConfig,
): Promise<string> {
	const db = serviceDb();
	const paymentMethod = metaPaymentMethod(p.paymentMethod);
	const confirmed = confirmedPixels(signal.previous);
	const event = buildEvent({
		actionSource: visitor.userAgent ? "website" : "system_generated",
		customData: {
			...saleCustomData(p, itemsOf(p)),
			...(paymentMethod ? { payment_method: paymentMethod } : {}),
		},
		eventId: signal.eventId,
		eventName: signal.eventName,
		eventSourceUrl: signal.eventSourceUrl,
		eventTime: signal.occurredAt,
		person: salePerson(p, visitor, signal.occurredAt),
	});
	try {
		const pending = config.pixels.filter(px => !confirmed[px.pixelId]);
		const { payload, responses } = await sendToPixels(pending, event, config.testEventCode);
		const all = { ...confirmed, ...responses };
		await db
			.update(eventsLog)
			.set({ payloadMeta: payload, responseMeta: all })
			.where(eq(eventsLog.id, signal.id));
		return Object.values(all).every(r => r.ok) ? "enviado" : "falhou";
	} catch (error) {
		console.error(`[capi] falha ao enviar ${signal.eventName}`, signal.eventId, safeErrorMessage(error));
		await db
			.update(eventsLog)
			.set({
				payloadMeta: { data: [event] },
				responseMeta: { ...confirmed, error: "falha interna no envio" },
			})
			.where(eq(eventsLog.id, signal.id));
		return "falhou";
	}
}

/**
 * Reenvia os eventos de pagamento que a Meta não confirmou (ou cujo envio nem chegou a sair, com o app
 * reiniciado). Mesmo event_id: a Meta não conta duas vezes. Quem revogou depois, virou teste ou pediu
 * exclusão (linha apagada) fica de fora.
 */
export async function retryPaymentSignals(windowMs: number, now = new Date()): Promise<number> {
	const config = await getRuntimeConfig();
	if (!config.pixels.length) return 0;
	const db = serviceDb();
	const found = await db.execute<{ id: number; purchase_id: number }>(sql`
    select l.id, p.id as purchase_id
    from events_log l join purchases p on l.event_id = lower(l.event_name) || '_' || p.transaction_id
    where l.event_name in ('AddPaymentInfo', 'PixGerado', 'CartaoRecusado')
      and l.created_at > now() - interval '7 days'
      and p.marketing_consent is true and not p.is_renewal
      and (l.response_meta is null or l.response_meta ? 'error'
        or jsonb_path_exists(l.response_meta, '$.*.ok ? (@ == false)'))
      and not coalesce(l.response_meta ? 'test' or l.response_meta ? 'skipped', false)
    order by l.created_at
    limit 200`);
	let sent = 0;
	for (const { id, purchase_id } of found.rows) {
		const [row] = await db
			.select()
			.from(eventsLog)
			.where(eq(eventsLog.id, Number(id)));
		if (!row || !isRetryWindow(row.createdAt, now, windowMs)) continue;
		const [p] = await db
			.select()
			.from(purchases)
			.where(eq(purchases.id, Number(purchase_id)));
		const [visitor] = p?.trckUserId
			? await db.select().from(visitors).where(eq(visitors.trckUserId, p.trckUserId)).limit(1)
			: [];
		if (!p || !visitor || visitor.consentMarketing === false || visitor.isTest) continue;
		await sendSignal(
			{
				eventId: row.eventId,
				eventName: row.eventName,
				eventSourceUrl: row.eventSourceUrl,
				id: row.id,
				occurredAt: row.createdAt,
				previous: row.responseMeta,
			},
			p,
			visitor,
			config,
		);
		sent++;
	}
	return sent;
}
