import "server-only";
import { and, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { serviceDb } from "@/db";
import { purchases, visitors, webhookEvents } from "@/db/schema";
import type { PrivacyMode } from "@/lib/privacy/mode";
import { hashed, normEmail, normName, normPhone, splitFullName } from "@/lib/tracking/normalize";
import { BANNER_REJECTED_REASON } from "./consent";
import { saleMarketingAllowed } from "./marketing";
import {
	nextRenewalFlag,
	nextStatus,
	postApprovalOnly,
	type SalesEvent,
	toPurchaseFields,
} from "./simintpay";

type Tx = Parameters<Parameters<ReturnType<typeof serviceDb>["transaction"]>[0]>[0];
type VisitorRow = typeof visitors.$inferSelect;

export interface MatchResult {
	found: boolean;
	by: "trck_user_id" | "email" | "phone" | null;
	reason: string;
	/** Recusa explícita do banner na visita da compra (painel: "Banner recusado"). */
	consent?: "rejected";
}

/** Liga a venda ao visitante: 1º pelo trck_user_id (src), depois email, depois telefone. */
export async function matchVisitor(
	tx: Tx,
	input: { trckUserId: string | null; emHash: string | null; phHash: string | null; src: string | null },
): Promise<{ visitor: VisitorRow | null; match: MatchResult }> {
	if (input.trckUserId) {
		const [v] = await tx
			.select()
			.from(visitors)
			.where(eq(visitors.trckUserId, input.trckUserId))
			.limit(1);
		if (v)
			return {
				match: { by: "trck_user_id", found: true, reason: "src do checkout = trck_user_id" },
				visitor: v,
			};
	}
	if (input.emHash) {
		const [v] = await tx
			.select()
			.from(visitors)
			.where(eq(visitors.emHash, input.emHash))
			.orderBy(desc(visitors.updatedAt))
			.limit(1);
		if (v)
			return { match: { by: "email", found: true, reason: "mesmo email de um visitante" }, visitor: v };
	}
	if (input.phHash) {
		const [v] = await tx
			.select()
			.from(visitors)
			.where(eq(visitors.phHash, input.phHash))
			.orderBy(desc(visitors.updatedAt))
			.limit(1);
		if (v)
			return {
				match: { by: "phone", found: true, reason: "mesmo telefone de um visitante" },
				visitor: v,
			};
	}
	const reason = input.trckUserId
		? "trck_user_id do src não existe em visitors e email/telefone não bateram"
		: input.src
			? "src não é um trck_user_id e email/telefone não bateram"
			: "sem src no checkout e email/telefone não bateram";
	return { match: { by: null, found: false, reason }, visitor: null };
}

/** Campos da venda que vêm do visitante (ou do clique no anúncio). */
const VISITOR_FIELDS = [
	"trckUserId",
	"fbc",
	"fbclid",
	"fbp",
	"gaClientId",
	"gaSessionId",
	"geoCity",
	"geoCountry",
	"geoRegion",
	"utmSource",
	"utmMedium",
	"utmCampaign",
	"utmTerm",
	"utmContent",
] as const;

const REJECTED_MATCH: MatchResult = {
	by: null,
	consent: "rejected",
	found: false,
	reason: BANNER_REJECTED_REASON,
};

/**
 * Grava/atualiza a compra (UPSERT por transaction_id, com precedência de status).
 * Retorna o id da compra e o status final.
 */
export async function upsertPurchase(
	event: SalesEvent,
	currency: string,
	options: { mode: PrivacyMode; erased: boolean },
) {
	const f = toPurchaseFields(event);
	const email = normEmail(event.customerEmail);
	const names = splitFullName(event.customerName);
	const emHash = hashed(email);
	const phHash = hashed(normPhone(event.phone));

	return serviceDb().transaction(async tx => {
		// Recusa do banner na visita da compra: a venda não se liga a nenhum visitante (nem a um aceite
		// antigo achado pelo e-mail ou por um telefone compartilhado) e não vai à Meta nem ao GA4.
		const { visitor, match } = f.consentRejected
			? { match: REJECTED_MATCH, visitor: null }
			: await matchVisitor(tx, {
					emHash,
					phHash,
					src: f.src,
					trckUserId: f.trckUserIdFromSrc,
				});

		// Último toque exato do checkout tem prioridade; senão, o que o visitante tinha.
		const utm = f.hasUtm
			? f.utm
			: {
					utmCampaign: visitor?.utmCampaign ?? null,
					utmContent: visitor?.utmContent ?? null,
					utmMedium: visitor?.utmMedium ?? null,
					utmSource: visitor?.utmSource ?? null,
					utmTerm: visitor?.utmTerm ?? null,
				};

		const base = {
			currency,
			email,
			emHash,
			fnHash: hashed(names.fn ? normName(names.fn) : null),
			items: f.items,
			lnHash: hashed(names.ln ? normName(names.ln) : null),
			// LGPD: só vai à Meta/GA4 com o marketing permitido (aceite ou, no modo sem aviso, sem recusa).
			marketingConsent: saleMarketingAllowed({
				erased: options.erased,
				mode: options.mode,
				rejected: f.consentRejected,
				visitor,
			}),
			netValue: f.netValue,
			paymentMethod: f.paymentMethod,
			phHash,
			product: f.product,
			trckUserId: visitor?.trckUserId ?? f.trckUserIdFromSrc,
			value: f.value,
			...utm,
			fbc: f.fbc ?? visitor?.fbc ?? null,
			fbclid: f.fbclid,
			fbp: f.fbp ?? visitor?.fbp ?? null,
			gaClientId: visitor?.gaClientId ?? null,
			gaSessionId: visitor?.gaSessionId ?? null,
			geoCity: visitor?.geoCity ?? null,
			geoCountry: visitor?.geoCountry ?? null,
			geoRegion: visitor?.geoRegion ?? null,
			match,
			metaEventId: `purchase_${f.transactionId}`,
			src: f.src,
			webhookRaw: event,
		};
		// Afiliado: o do evento da SimIntPay manda (código, comissão e nome andam juntos); a reserva
		// tracking.aff só preenche o código, sem comissão.
		const affiliate = {
			affiliateCode: f.affiliate?.value.code ?? null,
			affiliateCommission: f.affiliate?.value.commission ?? null,
			affiliateName: f.affiliate?.value.name ?? null,
		};
		const isApproval = f.status === "approved";
		const isRefund = f.status === "refunded" || f.status === "chargeback";

		const [created] = await tx
			.insert(purchases)
			.values({
				status: f.status,
				transactionId: f.transactionId,
				...base,
				...affiliate,
				approvedAt: isApproval ? f.occurredAt : null,
				isRenewal: f.isRenewal,
				occurredAt: f.occurredAt,
				refundedAt: isRefund ? f.occurredAt : null,
			})
			.onConflictDoNothing({ target: purchases.transactionId })
			.returning({ id: purchases.id, status: purchases.status });
		if (created) return { match, purchaseId: created.id, status: created.status, visitor };

		const [existing] = await tx
			.select({
				approvedAt: purchases.approvedAt,
				id: purchases.id,
				isRenewal: purchases.isRenewal,
				match: purchases.match,
				status: purchases.status,
				trckUserId: purchases.trckUserId,
			})
			.from(purchases)
			.where(eq(purchases.transactionId, f.transactionId))
			.for("update");
		// Aviso atrasado (mais velho que outro já processado do mesmo pedido) não troca o status do mesmo nível.
		const [newer] = await tx
			.select({ id: webhookEvents.id })
			.from(webhookEvents)
			.where(
				and(
					eq(webhookEvents.orderId, f.transactionId),
					ne(webhookEvents.eventId, event.eventId),
					isNotNull(webhookEvents.processedAt),
					sql`(${webhookEvents.payload}->>'occurredAt')::timestamptz > ${f.occurredAt}`,
				),
			)
			.limit(1);
		const status = nextStatus(existing.status, f.status, !!newer);

		// Venda já aprovada + evento que não é aprovação: só status e data do reembolso mudam.
		if (postApprovalOnly(existing.approvedAt, f.status)) {
			await tx
				.update(purchases)
				.set({
					refundedAt: isRefund
						? sql`coalesce(${purchases.refundedAt}, ${f.occurredAt})`
						: purchases.refundedAt,
					status,
					updatedAt: new Date(),
				})
				.where(eq(purchases.id, existing.id));
			return { match: existing.match as MatchResult, purchaseId: existing.id, status, visitor: null };
		}
		const keepOldMatch =
			!f.consentRejected && !match.found && (existing.match as MatchResult | null)?.found;

		// Eventos seguintes (reembolso, chargeback...) costumam vir SEM tracking/email.
		// Só troca um campo se o evento novo trouxer valor; senão mantém o que já estava gravado.
		const merged: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(base)) {
			const column = purchases[key as keyof typeof purchases.$inferSelect];
			merged[key] = value === null || value === undefined ? column : value;
		}
		// UTMs andam juntas: sem UTM no evento novo, mantém o conjunto anterior inteiro.
		if (!f.hasUtm) {
			for (const key of ["utmSource", "utmMedium", "utmCampaign", "utmTerm", "utmContent"] as const) {
				merged[key] = purchases[key];
			}
		}
		// A ligação antiga fica inteira: com ela, o visitante e o aceite de marketing dele.
		if (keepOldMatch) {
			merged.match = purchases.match;
			merged.trckUserId = purchases.trckUserId;
			merged.marketingConsent = purchases.marketingConsent;
		}
		// Recusa: apaga a ligação e os dados de visitante que um evento anterior tenha gravado.
		if (f.consentRejected) {
			for (const key of VISITOR_FIELDS) merged[key] = null;
		}
		// Afiliado: evento com `affiliate` troca o conjunto inteiro; só com a reserva preenche o código
		// se a venda ainda não tinha; sem nenhum dos dois mantém o que estava.
		if (f.affiliate?.authoritative) Object.assign(merged, affiliate);
		else if (f.affiliate)
			merged.affiliateCode = sql`coalesce(${purchases.affiliateCode}, ${f.affiliate.value.code})`;

		await tx
			.update(purchases)
			.set({
				...(merged as typeof base),
				approvedAt: isApproval
					? sql`coalesce(${purchases.approvedAt}, ${f.occurredAt})`
					: purchases.approvedAt,
				isRenewal: nextRenewalFlag(existing.approvedAt, existing.isRenewal, f.isRenewal),
				// Aprovação define o momento da venda; reembolso registra quando aconteceu.
				occurredAt: isApproval
					? f.occurredAt
					: sql`coalesce(${purchases.occurredAt}, ${f.occurredAt})`,
				refundedAt: isRefund
					? sql`coalesce(${purchases.refundedAt}, ${f.occurredAt})`
					: purchases.refundedAt,
				status,
				updatedAt: new Date(),
			})
			.where(eq(purchases.id, existing.id));
		return {
			match: keepOldMatch ? (existing.match as MatchResult) : match,
			purchaseId: existing.id,
			status,
			visitor,
		};
	});
}
