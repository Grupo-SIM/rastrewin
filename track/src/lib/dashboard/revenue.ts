import "server-only";
import { sql } from "drizzle-orm";
import { isAdmin } from "@/lib/dal";
import { BANNER_REJECTED_REASON } from "@/lib/sales/consent";
import { revokedSale } from "@/lib/tracking/revoked";
import {
	ACTIVE_SALE,
	adAccounts,
	type AdAccountsView,
	adAccountsView,
	affiliateFilter,
	affiliateNameSql,
	type AffiliateOption,
	affiliateOptions,
	notTest,
	num,
	pageParam,
	param,
	REFUNDED,
	rows,
	type SearchParams,
	type TestExcluded,
	testExcluded,
	withDashboard,
} from "./context";
import { type DailyPoint, fillDays } from "./overview";
import type { Period } from "./period";

export const PURCHASE_STATUS_FILTERS = [
	{ key: "todas", label: "Todas" },
	{ key: "aprovadas", label: "Aprovadas" },
	{ key: "reembolsadas", label: "Reembolsadas / chargeback" },
	{ key: "pendentes", label: "Pendentes" },
	{ key: "recusadas", label: "Recusadas / expiradas" },
] as const;

const STATUS_SQL: Record<string, ReturnType<typeof sql>> = {
	aprovadas: sql`p.status in ${ACTIVE_SALE}`,
	pendentes: sql`p.status = 'pending'`,
	recusadas: sql`p.status in ('declined', 'expired')`,
	reembolsadas: sql`p.status in ${REFUNDED}`,
};

/**
 * Por que a venda (alias `p`) não vai à Meta nem ao GA4 (LGPD): recusou o rastreio (no cadastro ou pelo
 * aviso/rodapé, inclusive depois da compra), não tem visitante ligado, ou o visitante nunca aceitou
 * (modo com aviso, visitante de antes do aviso).
 */
const NOT_SENT = sql`case when (p.match->>'consent' = 'rejected' or p.match->>'reason' = ${BANNER_REJECTED_REASON}) is true or ${revokedSale("p.trck_user_id")} then 'recusou' when p.trck_user_id is null then 'sem_visitante' else 'sem_consentimento' end`;
const notAllowed = sql`p.marketing_consent is not true or ${revokedSale("p.trck_user_id")}`;

/** Status do envio da venda (alias `p`) à Meta: o mesmo no Faturamento e nas linhas Purchase de Eventos. */
export const PURCHASE_META_STATUS = sql`case when p.is_renewal then 'renovacao' when p.meta_sent_at is not null then 'ok' when not ${notTest("p.trck_user_id")} then 'teste' when ${notAllowed} then ${NOT_SENT} when p.meta_attempts > 0 then 'erro' else 'pendente' end`;
const PURCHASE_GA4_STATUS = sql`case when p.is_renewal then 'renovacao' when p.ga4_sent_at is not null then 'ok' when not ${notTest("p.trck_user_id")} then 'teste' when ${notAllowed} then ${NOT_SENT} when p.ga4_attempts > 0 then 'erro' else 'pendente' end`;

/** Venda não enviada por LGPD (ver NOT_SENT). */
export const NOT_SENT_STATUSES = ["recusou", "sem_visitante", "sem_consentimento"] as const;
export type DeliveryStatus =
	"ok" | "erro" | "pendente" | "renovacao" | "teste" | (typeof NOT_SENT_STATUSES)[number];

export interface PurchaseRow {
	id: number;
	transactionId: string;
	date: string;
	product: string | null;
	value: number;
	currency: string;
	status: string;
	paymentMethod: string | null;
	utmSource: string | null;
	utmCampaign: string | null;
	/** Afiliado da venda (código, nome da SimIntPay e comissão em reais; null sem afiliado/comissão). */
	affiliateCode: string | null;
	affiliateName: string | null;
	affiliateCommission: number | null;
	matchedBy: string | null;
	/** O comprador clicou em "Recusar" no banner na visita da compra (rótulo "Banner recusado"). */
	bannerRejected: boolean;
	/**
	 * ok = enviado; erro = tentou e falhou; pendente = ainda não tentou (ou sem conta ativa);
	 * renovacao = não vai à Meta/GA4; recusou / sem_visitante / sem_consentimento = não vai, por LGPD
	 * (NOT_SENT); teste = visitante de teste (modo teste), não vai.
	 */
	metaStatus: DeliveryStatus;
	ga4Status: DeliveryStatus;
	/** Venda de visitante de teste: aparece na tabela, fora dos totais (plano 0008). */
	isTest: boolean;
}

/** Linha do card "Por afiliado". code null = vendas sem afiliado. */
export interface AffiliateStat {
	code: string | null;
	name: string | null;
	/** Vendas NOVAS (aquisição): renovações ficam em `renewals`. */
	sales: number;
	renewals: number;
	/** Receita de TODAS as vendas (dinheiro que entrou), renovações incluídas. */
	revenue: number;
	/** Receita líquida: valor líquido (após as taxas) das mesmas vendas; sem ele, o bruto. */
	netRevenue: number;
	/** Comissão das vendas ativas (inclui a de renovações, quando a SimIntPay a paga). */
	commission: number;
	/** Líquido do dono: valor líquido (após taxas) menos a comissão. */
	net: number;
}

export interface Revenue {
	adAccounts: AdAccountsView;
	affiliates: AffiliateOption[];
	/** A busca olha o e-mail do comprador? Só para Administrador (o Colaborador não descobre se um e-mail comprou). */
	searchesEmail: boolean;
	byAffiliate: AffiliateStat[];
	period: Period;
	timeZone: string;
	currency: string;
	kpis: {
		revenue: number;
		revenuePrev: number;
		net: number;
		purchases: number;
		purchasesPrev: number;
		refunds: number;
		refundsValue: number;
		/** Renovações (recompra de quem já tinha pago): já incluídas em receita e compras. */
		renewals: number;
		renewalsPrev: number;
		renewalsValue: number;
	};
	revenueByDay: DailyPoint[];
	byPaymentMethod: { key: string; label: string; value: number; count: number }[];
	table: { rows: PurchaseRow[]; total: number; page: number; pageSize: number; status: string; q: string };
	/** Visitantes de teste do período, fora dos totais (nota). */
	testExcluded: TestExcluded;
}

const PAYMENT_LABEL: Record<string, string> = { BOLETO: "Boleto", CREDIT_CARD: "Cartão", PIX: "PIX" };
const PAGE_SIZE = 25;

export async function getRevenue(sp: SearchParams): Promise<Revenue> {
	const searchesEmail = await isAdmin();
	return withDashboard(sp, async ({ tx, tz, period, currency }) => {
		// Período anterior = [ps, pe). Nos filtros de mês ele não encosta no atual (01–08/10 × 01–08/11).
		const { start: s, end: e, prevStart: ps, prevEnd: pe } = period;
		const d = sql`coalesce(occurred_at, created_at)`;
		// Totais e cards: filtros de afiliado e de conta e SEM as vendas de visitante de teste (a tabela mostra, com selo).
		const acc = await adAccounts(tx, sp);
		const aff = sql`${affiliateFilter(sp)} and ${acc.filter("purchases")} and ${notTest("purchases.trck_user_id")}`;

		const [k] = await rows<Record<string, unknown>>(
			tx,
			sql`
      select
        count(*) filter (where ${d} >= ${s}) as purchases,
        coalesce(sum(value) filter (where ${d} >= ${s}), 0) as revenue,
        coalesce(sum(coalesce(net_value, value)) filter (where ${d} >= ${s}), 0) as net,
        count(*) filter (where ${d} < ${pe}) as purchases_prev,
        coalesce(sum(value) filter (where ${d} < ${pe}), 0) as revenue_prev,
        count(*) filter (where ${d} >= ${s} and is_renewal) as renewals,
        coalesce(sum(value) filter (where ${d} >= ${s} and is_renewal), 0) as renewals_value,
        count(*) filter (where ${d} < ${pe} and is_renewal) as renewals_prev
      from purchases where status in ${ACTIVE_SALE} and ${d} >= ${ps} and ${d} < ${e} and ${aff}`,
		);

		const [r] = await rows<Record<string, unknown>>(
			tx,
			sql`
      select count(*) as refunds, coalesce(sum(value), 0) as refunds_value from purchases
      where status in ${REFUNDED} and coalesce(refunded_at, updated_at) >= ${s} and coalesce(refunded_at, updated_at) < ${e} and ${aff}`,
		);

		const byDay = await rows<{ day: string; value: unknown }>(
			tx,
			sql`
      select ((${d} at time zone ${tz})::date)::text as day, sum(value) as value from purchases
      where status in ${ACTIVE_SALE} and ${d} >= ${s} and ${d} < ${e} and ${aff} group by 1`,
		);

		const methods = await rows<{ key: string; value: unknown; count: unknown }>(
			tx,
			sql`
      select coalesce(payment_method, 'OUTRO') as key, sum(value) as value, count(*) as count from purchases
      where status in ${ACTIVE_SALE} and ${d} >= ${s} and ${d} < ${e} and ${aff}
      group by 1 order by sum(value) desc`,
		);

		// Por afiliado: receita conta tudo (é dinheiro que entrou); vendas (aquisição) só as novas.
		const affRows = await rows<Record<string, unknown>>(
			tx,
			sql`
      select affiliate_code as code,
             ${affiliateNameSql("purchases.affiliate_code", "(array_agg(affiliate_name order by updated_at desc) filter (where affiliate_name is not null))[1]")} as name,
             count(*) filter (where not is_renewal) as sales,
             count(*) filter (where is_renewal) as renewals,
             coalesce(sum(value), 0) as revenue,
             coalesce(sum(coalesce(net_value, value)), 0) as net_revenue,
             coalesce(sum(affiliate_commission), 0) as commission,
             coalesce(sum(coalesce(net_value, value)), 0) - coalesce(sum(affiliate_commission), 0) as net
      from purchases
      where status in ${ACTIVE_SALE} and ${d} >= ${s} and ${d} < ${e} and ${aff}
      group by affiliate_code order by sum(value) desc`,
		);
		const affiliates = await affiliateOptions(tx, sp);

		// tabela
		const status = PURCHASE_STATUS_FILTERS.some(f => f.key === param(sp, "status"))
			? param(sp, "status")!
			: "todas";
		const q = (param(sp, "q") ?? "").trim().slice(0, 100);
		const page = pageParam(sp);
		const where = sql.join(
			[
				affiliateFilter(sp, "p.affiliate_code"),
				acc.filter("p"),
				sql`coalesce(p.occurred_at, p.created_at) >= ${s} and coalesce(p.occurred_at, p.created_at) < ${e}`,
				...(STATUS_SQL[status] ? [STATUS_SQL[status]] : []),
				...(q
					? [
							searchesEmail
								? sql`(p.transaction_id ilike ${`%${q}%`} or p.email ilike ${`%${q}%`} or p.product ilike ${`%${q}%`})`
								: sql`(p.transaction_id ilike ${`%${q}%`} or p.product ilike ${`%${q}%`})`,
						]
					: []),
			],
			sql` and `,
		);
		const [{ total }] = await rows<{ total: unknown }>(
			tx,
			sql`select count(*) as total from purchases p where ${where}`,
		);
		const list = await rows<Record<string, unknown>>(
			tx,
			sql`
      select p.id, p.transaction_id, coalesce(p.occurred_at, p.created_at) as date, p.product, p.value, p.currency, p.status,
             p.payment_method, p.utm_source, p.utm_campaign, p.match->>'by' as matched_by,
             p.affiliate_code, ${affiliateNameSql("p.affiliate_code", "p.affiliate_name")} as affiliate_name, p.affiliate_commission,
             (p.match->>'consent' = 'rejected' or p.match->>'reason' = ${BANNER_REJECTED_REASON}) is true as banner_rejected,
             not ${notTest("p.trck_user_id")} as is_test,
             ${PURCHASE_META_STATUS} as meta_status,
             ${PURCHASE_GA4_STATUS} as ga4_status
      from purchases p where ${where}
      order by coalesce(p.occurred_at, p.created_at) desc, p.id desc
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
		);

		return {
			adAccounts: adAccountsView(acc),
			affiliates,
			byAffiliate: affRows.map(a => ({
				code: (a.code as string | null) ?? null,
				commission: num(a.commission),
				name: (a.name as string | null) ?? null,
				net: num(a.net),
				netRevenue: num(a.net_revenue),
				renewals: num(a.renewals),
				revenue: num(a.revenue),
				sales: num(a.sales),
			})),
			byPaymentMethod: methods.map(m => ({
				count: num(m.count),
				key: m.key,
				label: PAYMENT_LABEL[m.key] ?? (m.key === "OUTRO" ? "Outro" : m.key),
				value: num(m.value),
			})),
			currency,
			kpis: {
				net: num(k.net),
				purchases: num(k.purchases),
				purchasesPrev: num(k.purchases_prev),
				refunds: num(r.refunds),
				refundsValue: num(r.refunds_value),
				renewals: num(k.renewals),
				renewalsPrev: num(k.renewals_prev),
				renewalsValue: num(k.renewals_value),
				revenue: num(k.revenue),
				revenuePrev: num(k.revenue_prev),
			},
			period,
			revenueByDay: fillDays(period, byDay),
			searchesEmail,
			table: {
				page,
				pageSize: PAGE_SIZE,
				q,
				rows: list.map(x => ({
					affiliateCode: (x.affiliate_code as string | null) ?? null,
					affiliateCommission: x.affiliate_commission === null ? null : num(x.affiliate_commission),
					affiliateName: (x.affiliate_name as string | null) ?? null,
					bannerRejected: x.banner_rejected === true,
					currency: String(x.currency),
					date: new Date(x.date as string).toISOString(),
					ga4Status: x.ga4_status as PurchaseRow["ga4Status"],
					id: num(x.id),
					isTest: x.is_test === true,
					matchedBy: (x.matched_by as string) ?? null,
					metaStatus: x.meta_status as PurchaseRow["metaStatus"],
					paymentMethod: (x.payment_method as string) ?? null,
					product: (x.product as string) ?? null,
					status: String(x.status),
					transactionId: String(x.transaction_id),
					utmCampaign: (x.utm_campaign as string) ?? null,
					utmSource: (x.utm_source as string) ?? null,
					value: num(x.value),
				})),
				status,
				total: num(total),
			},
			testExcluded: await testExcluded(tx, period),
			timeZone: tz,
		};
	});
}
