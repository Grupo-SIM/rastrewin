import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { connection } from "next/server";
import { serviceDb } from "@/db";
import { metaAdAccounts, metaAdObjects } from "@/db/schema";
import { type AdAccountOption, NO_AD_ACCOUNT } from "@/lib/dashboard/ad-account";
import {
	ACTIVE_SALE,
	adAccountOptions,
	notTest,
	num,
	param,
	rows,
	type SearchParams,
	type TestExcluded,
	testExcluded,
	withDashboard,
} from "@/lib/dashboard/context";
import { daysBetween, daysOf, localDate, maxLookback, type Period, withFrom } from "@/lib/dashboard/period";
import { safeErrorMessage } from "@/lib/errors";
import { decryptSecret } from "@/lib/secrets";
import {
	attributePurchase,
	buildTree,
	dailySeries,
	effectiveSpend,
	indexInsights,
	type InsightRow,
	type Metrics,
	type SalePurchase,
	type SpendSummary,
	unknownIds,
	withAccounts,
} from "./build";
import {
	type AdAccount,
	cachedTimeZone,
	getInsights,
	getStructure,
	type InsightsResult,
	peekInsights,
} from "./cache";
import {
	combineStructures,
	mergeStructure,
	rowsForSales,
	splitArchived,
	statusOf,
	type StructuredNode,
	sumMetrics,
} from "./structure";
import { type ZoneNote, zoneNotes } from "./zone";

/** Contas de anúncio ATIVAS, com token decifrado (só no servidor). */
export async function listAdAccounts(): Promise<AdAccount[]> {
	return serviceDb()
		.select({
			adAccountId: metaAdAccounts.adAccountId,
			label: metaAdAccounts.label,
			token: decryptSecret(metaAdAccounts.adsTokenEnc),
		})
		.from(metaAdAccounts)
		.where(eq(metaAdAccounts.active, true))
		.orderBy(metaAdAccounts.createdAt);
}

/**
 * Vendas com a conta dos IDs que as linhas não reconhecem, para o NOME da campanha não levar a venda
 * para outra conta. Só consulta quando há algum; se falhar, as vendas ficam como vieram.
 */
async function salesWithAccounts(sales: SalePurchase[], insightRows: InsightRow[]): Promise<SalePurchase[]> {
	const ids = unknownIds(sales, indexInsights(insightRows));
	if (!ids.length) return sales;
	try {
		const list = await serviceDb()
			.select({ account: metaAdObjects.adAccountId, id: metaAdObjects.objectId })
			.from(metaAdObjects)
			.where(inArray(metaAdObjects.objectId, ids));
		return withAccounts(sales, new Map(list.map(o => [o.id, o.account])));
	} catch (error) {
		console.error("[campanhas] conta das vendas:", safeErrorMessage(error));
		return sales;
	}
}

/** Campanha → conta, pelas linhas de cada conta. */
function accountsOf(sources: { adAccountId: string; rows: InsightRow[] }[]): Map<string, string> {
	const out = new Map<string, string>();
	for (const s of sources) for (const row of s.rows) out.set(row.campaignId, s.adAccountId);
	return out;
}

export interface CampaignsView {
	period: Period;
	timeZone: string;
	currency: string;
	/** Contas LIGADAS no painel (as desligadas não são consultadas e não entram no menu daqui). */
	accounts: AdAccountOption[];
	selected: string | null;
	results: Omit<InsightsResult, "rows" | "firstDay" | "half" | "truncated" | "accountTotals">[];
	/**
	 * A Meta tinha mais linhas (anúncio × dia) que o limite: a árvore está incompleta.
	 * incomplete = além disso, os totais da conta não vieram, então o gasto mostrado é menor que o real.
	 */
	detail: { truncated: boolean; incomplete: boolean };
	/** Situação e orçamento: avisos por conta (sem estrutura) e se alguma lista veio cortada. */
	structure: { notices: { adAccountId: string; label: string; notice: string }[]; truncated: boolean };
	tree: StructuredNode[];
	/** Campanhas arquivadas ou excluídas com gasto no período (grupo fechado no fim) e a soma delas. */
	archived: { nodes: StructuredNode[]; totals: Metrics } | null;
	totals: Metrics;
	prevTotals: Metrics | null;
	unattributed: Metrics | null;
	campaignAccount: Record<string, string>;
	daily: { day: string; spend: number; revenue: number }[];
	dailyAvailable: boolean;
	salesWithCampaignUtm: number;
	salesInPeriod: number;
	/** Contas em fuso diferente do painel: os dias do gasto são os delas. */
	zones: ZoneNote[];
	/** Alguma conta trouxe dados da Meta (cache ou consulta); sem isso o gasto é desconhecido. */
	metaData: boolean;
	/** Visitantes de teste do período: as vendas deles ficam fora (nota). */
	testExcluded: TestExcluded;
}

async function loadSales(sp: SearchParams) {
	return withDashboard(sp, async ({ tx, tz, period, currency }) => {
		const load = async (start: Date, end: Date) =>
			(
				await rows<Record<string, unknown>>(
					tx,
					sql`
          select id, value, ((coalesce(occurred_at, created_at) at time zone ${tz})::date)::text as day,
                 utm_campaign, utm_term, utm_content
          from purchases
          where status in ${ACTIVE_SALE} and not is_renewal and coalesce(occurred_at, created_at) >= ${start} and coalesce(occurred_at, created_at) < ${end}
            and ${notTest("purchases.trck_user_id")}`,
				)
			).map((r): SalePurchase => ({
				day: String(r.day),
				id: num(r.id),
				utmCampaign: (r.utm_campaign as string) ?? null,
				utmContent: (r.utm_content as string) ?? null,
				utmTerm: (r.utm_term as string) ?? null,
				value: num(r.value),
			}));
		return {
			accountOptions: (await adAccountOptions(tx)).filter(a => a.on),
			currency,
			period,
			prevSales: period.compare ? await load(period.prevStart, period.prevEnd) : [],
			sales: await load(period.start, period.end),
			testExcluded: await testExcluded(tx, period),
			tz,
		};
	});
}

/**
 * Intervalo pedido à Meta. Em "Máximo", sempre desde o limite de 37 meses: o total não muda (não há
 * gasto antes do 1º), a chave do cache fica estável e a mesma consulta descobre o 1º dia com gasto.
 */
export function metaRange(period: Period): { since: string; days: number; max: boolean } {
	if (period.key !== "max") return { days: period.days, max: false, since: period.from };
	const since = maxLookback(period.to);
	return { days: daysBetween(since, period.to) + 1, max: true, since };
}

export interface AdSpend {
	/** Há conta de anúncios ligada no painel. */
	configured: boolean;
	/** Gasto das contas consultadas (todas as ligadas, ou a escolhida); null se nenhuma trouxe dados. */
	spend: number | null;
	/** Impressões, cliques no link e páginas carregadas das mesmas contas (null como o gasto). */
	impressions: number | null;
	linkClicks: number | null;
	/** null também quando alguma cópia do cache é anterior à leitura desse número. */
	landingPageViews: number | null;
	/** Gasto do período anterior, SÓ se já estiver em cache (null = sem comparação). */
	prevSpend: number | null;
	notice: string | null;
	/** A conta escolhida não tem gasto para consultar (desligada no painel ou "Sem conta identificada"). */
	noSpend: boolean;
	/**
	 * Contas ligadas que não trouxeram dados quando outras trouxeram (nome de cada uma): o gasto é parcial.
	 * Vazio quando todas vieram ou nenhuma veio (aí spend é null, com o aviso).
	 */
	missing: string[];
	/** A Meta cortou o detalhe e os totais da conta não vieram: o gasto está abaixo do real. */
	incomplete: boolean;
	/** Só no "Máximo": dia do primeiro gasto da conta na Meta (o gasto conta desde ele). */
	firstDay: string | null;
	/** Contas em fuso diferente do painel: os dias do gasto são os delas. */
	zones: ZoneNote[];
	/** Só há uma cópia buscada antes do fim do período: o gasto está pela metade. */
	half: boolean;
}

/** Com o detalhe cortado, gasto/impressões/cliques vêm dos totais da conta (exatos). */
function withSpend(totals: Metrics, s: SpendSummary): Metrics {
	if (!s.truncated) return totals;
	return {
		...totals,
		clicks: s.clicks,
		impressions: s.impressions,
		linkClicks: s.linkClicks,
		spend: s.spend,
	};
}

const NO_SPEND: AdSpend = {
	configured: true,
	firstDay: null,
	half: false,
	impressions: null,
	incomplete: false,
	landingPageViews: null,
	linkClicks: null,
	missing: [],
	noSpend: false,
	notice: null,
	prevSpend: null,
	spend: null,
	zones: [],
};

/**
 * Gasto da Meta para a Visão geral, de todas as contas ligadas ou só da escolhida (`conta`). Mesmos
 * argumentos de getInsights que a aba Campanhas usa: mesma chave de cache e mesmo limite, então uma
 * aba aquece o cache da outra.
 */
export async function getAdSpend(
	period: Period,
	timeZone: string,
	conta: string | null = null,
): Promise<AdSpend> {
	return (await loadAdSpend(period, timeZone, conta)).ads;
}

async function loadAdSpend(
	period: Period,
	timeZone: string,
	conta: string | null,
): Promise<{ ads: AdSpend; accounts: AdAccount[]; results: InsightsResult[] }> {
	const none = (ads: AdSpend) => ({ accounts: [], ads, results: [] });
	if (conta === NO_AD_ACCOUNT)
		return none({ ...NO_SPEND, noSpend: true, notice: "Visitas e vendas sem anúncio não têm gasto." });
	const all = await listAdAccounts();
	const accounts = conta ? all.filter(a => a.adAccountId === conta) : all;
	if (conta && !accounts.length)
		return none({ ...NO_SPEND, noSpend: true, notice: "Conta desligada em Configurações." });
	if (!accounts.length) return none({ ...NO_SPEND, configured: false });
	// Mesma proteção de getCampaigns contra a pré-renderização.
	await connection();
	const includesToday = period.to >= localDate(new Date(), timeZone);
	const meta = metaRange(period);
	const results = await Promise.all(
		accounts.map(a =>
			getInsights(a, meta.since, period.to, meta.days, includesToday, timeZone, meta.max),
		),
	);
	const withData = results.filter(r => r.fetchedAt !== null);
	const notice = results.find(r => r.notice)?.notice ?? null;
	const missing = withData.length ? results.filter(r => r.fetchedAt === null).map(r => r.label) : [];

	let prevSpend: number | null = null;
	// Gasto parcial não se compara com um período anterior completo.
	const half = results.some(r => r.half);
	if (period.compare && !missing.length && !half) {
		const prev = await Promise.all(
			accounts.map(a =>
				peekInsights(
					a,
					period.prevFrom,
					period.prevTo,
					daysBetween(period.prevFrom, period.prevTo) + 1,
					timeZone,
				),
			),
		);
		if (prev.every(r => r !== null)) prevSpend = effectiveSpend(prev.filter(r => r !== null)).spend;
	}

	const now = effectiveSpend(withData);
	// "Máximo": o gasto vem desde o 1º gasto da conta, que pode ser bem antes do 1º dado do track.
	const firstDay = meta.max
		? (results
				.map(r => r.firstDay)
				.filter((d): d is string => !!d && d >= meta.since)
				.sort()[0] ?? null)
		: null;
	const ads: AdSpend = {
		configured: true,
		firstDay,
		half,
		impressions: withData.length ? now.impressions : null,
		incomplete: now.incomplete,
		landingPageViews: withData.length ? now.landingPageViews : null,
		linkClicks: withData.length ? now.linkClicks : null,
		missing,
		noSpend: false,
		notice,
		prevSpend,
		spend: withData.length ? now.spend : null,
		zones: zoneNotes(
			await Promise.all(
				accounts.map(async a => ({
					label: a.label,
					timeZone: await cachedTimeZone(a.adAccountId),
				})),
			),
			timeZone,
		),
	};
	return { accounts, ads, results };
}

export interface UtmRef {
	utmCampaign: string | null;
	utmTerm: string | null;
	utmContent: string | null;
}

export interface FunnelCampaign {
	id: string;
	name: string;
	/** Gasto no período (das linhas por anúncio; 0 se o anúncio não entregou). */
	spend: number;
	/** Selo da situação (Ativa, Pausada…), quando a estrutura da conta está em cache. */
	status: string | null;
}

export interface AdFunnel {
	ads: AdSpend;
	/** Campanha de cada combinação de UTMs (`utmKey`), com a regra de Campanhas; ausente = sem campanha. */
	campaignByUtm: Map<string, string>;
	campaigns: Map<string, FunnelCampaign>;
}

/** Chave de uma combinação de UTMs (campanha, conjunto, anúncio). */
export const utmKey = (u: UtmRef) => JSON.stringify([u.utmCampaign, u.utmTerm, u.utmContent]);

/**
 * Gasto da Meta e a campanha de cada combinação de UTMs, para a aba Funil. Usa as mesmas chamadas e o
 * mesmo cache de getAdSpend e da aba Campanhas (nenhuma chamada nova) e a mesma atribuição: ID do anúncio >
 * conjunto > campanha > nome, com a estrutura da conta para anúncios que não entregaram no período.
 */
export async function getAdFunnel(
	period: Period,
	timeZone: string,
	conta: string | null,
	refs: UtmRef[],
): Promise<AdFunnel> {
	const { ads, accounts, results } = await loadAdSpend(period, timeZone, conta);
	const campaignByUtm = new Map<string, string>();
	const campaigns = new Map<string, FunnelCampaign>();
	if (!accounts.length) return { ads, campaignByUtm, campaigns };
	const unique = [...new Map(refs.map(r => [utmKey(r), r])).values()];
	const asSales: SalePurchase[] = unique.map((r, i) => ({ day: "", id: i, value: 0, ...r }));
	const structures = await Promise.all(accounts.map(a => getStructure(a)));
	const sources = results.map((r, i) => ({
		adAccountId: r.adAccountId,
		rows:
			r.fetchedAt === null
				? r.rows
				: [...r.rows, ...rowsForSales(asSales, r.rows, structures[i].structure)],
	}));
	const insightRows = sources.flatMap(r => r.rows);
	const idx = indexInsights(insightRows, accountsOf(sources));
	for (const sale of await salesWithAccounts(asSales, insightRows)) {
		const id = attributePurchase(sale, idx).campaignId;
		if (id) campaignByUtm.set(utmKey(sale), id);
	}
	const structure = combineStructures(structures.map(s => s.structure));
	for (const row of insightRows) {
		const c = campaigns.get(row.campaignId);
		if (c) c.spend += row.spend;
		else {
			const item = structure?.campaigns[row.campaignId];
			campaigns.set(row.campaignId, {
				id: row.campaignId,
				name: row.campaignName,
				spend: row.spend,
				status: item ? statusOf(item.status, item.end, new Date(), item.account).label : null,
			});
		}
	}
	return { ads, campaignByUtm, campaigns };
}

export async function getCampaigns(sp: SearchParams): Promise<CampaignsView> {
	// 1) vendas do período (RLS) — fora desta transação vem a chamada à Meta
	const loaded = await loadSales(sp);
	const { tz, currency, testExcluded: excluded } = loaded;
	let period = loaded.period;
	const all = await listAdAccounts();
	const wanted = param(sp, "conta");
	const selected = all.length > 1 && wanted && all.some(a => a.adAccountId === wanted) ? wanted : null;
	const accounts = selected ? all.filter(a => a.adAccountId === selected) : all;

	// 2) insights (cache → Meta, dentro do limite).
	// connection(): só segue na requisição REAL. Sem isso, a pré-renderização em tempo de requisição
	// (partialPrefetching) chegava a disparar a chamada à Meta e o Next a abortava.
	await connection();
	const includesToday = period.to >= localDate(new Date(), tz);
	const meta = metaRange(period);
	const results = await Promise.all(
		accounts.map(a => getInsights(a, meta.since, period.to, meta.days, includesToday, tz, meta.max)),
	);
	// "Máximo": se a Meta tem gasto antes do 1º dado do track, o período começa nele.
	// As vendas não mudam: não existem antes do 1º registro do track.
	if (meta.max) {
		const first = results
			.map(r => r.firstDay)
			.filter((d): d is string => !!d && d >= meta.since)
			.sort()[0];
		if (first && first < period.from) period = withFrom(period, first, tz);
	}
	// 2b) situação, orçamento e hierarquia (cache próprio por conta; não mexe no gasto).
	const structures = await Promise.all(accounts.map(a => getStructure(a)));
	// Venda de anúncio sem entrega no período: linha zerada, para a atribuição achar a campanha dele. Só
	// em conta cujos dados vieram (sem eles, não dá para dizer que o anúncio não entregou).
	const sources = results.map((r, i) => ({
		adAccountId: r.adAccountId,
		label: r.label,
		rows:
			r.fetchedAt === null
				? r.rows
				: [...r.rows, ...rowsForSales(loaded.sales, r.rows, structures[i].structure)],
	}));
	const insightRows: InsightRow[] = sources.flatMap(r => r.rows);
	const campaignAccount: Record<string, string> = {};
	for (const r of sources) for (const row of r.rows) campaignAccount[row.campaignId] = r.label;

	// 3) árvore + atribuição
	const accountOf = accountsOf(sources);
	const sales = await salesWithAccounts(loaded.sales, insightRows);
	const built = buildTree(insightRows, sales, accountOf);
	const attributedSales = selected ? sales.filter(s => built.attributions.get(s.id)?.level) : sales;
	const {
		tree,
		totals: treeTotals,
		unattributed,
		attributions,
	} = selected ? buildTree(insightRows, attributedSales, accountOf) : built;
	// 3b) situação e orçamento (não mexe em números nem na ordem).
	structures.forEach((s, i) => {
		for (const id of Object.keys(s.structure?.campaigns ?? {})) campaignAccount[id] ??= accounts[i].label;
	});
	const viewCurrency = results.find(r => r.currency)?.currency ?? currency;
	// Conta cujos dados da Meta não vieram (limite, erro) fica sem campanhas "sem entrega": sem os
	// números não dá para dizer que ela não entregou.
	const metaData = results.some(r => r.fetchedAt !== null);
	const structured = mergeStructure(
		tree,
		combineStructures(structures.map((s, i) => (results[i].fetchedAt !== null ? s.structure : null))),
		viewCurrency,
	);
	// Grupo "Arquivadas ou excluídas": só conta com lista completa pode dizer que uma campanha sumiu.
	const completeAccounts = new Set(
		accounts
			.filter((_, i) => structures[i].structure && !structures[i].structure?.truncated)
			.map(a => a.adAccountId),
	);
	const { current, archived } = splitArchived(structured, id =>
		completeAccounts.has(accountOf.get(id) ?? ""),
	);

	// Detalhe cortado pela Meta: os totais usam os da conta (a árvore segue com o que veio).
	const spendNow = effectiveSpend(results);
	const totals = withSpend(treeTotals, spendNow);

	// 4) período anterior só se já estiver em cache (sem chamada extra à Meta)
	const prevDays = daysBetween(period.prevFrom, period.prevTo) + 1;
	const prevSources = period.compare
		? await Promise.all(accounts.map(a => peekInsights(a, period.prevFrom, period.prevTo, prevDays, tz)))
		: [];
	const prevComplete = prevSources.filter(r => r !== null);
	let prevTotals: Metrics | null = null;
	if (period.compare && prevComplete.length === prevSources.length && accounts.length) {
		const prevSourceRows = prevComplete.map((r, i) => ({
			adAccountId: accounts[i].adAccountId,
			rows: [...r.rows, ...rowsForSales(loaded.prevSales, r.rows, structures[i].structure)],
		}));
		const prevRows = prevSourceRows.flatMap(r => r.rows);
		const prevSales = await salesWithAccounts(loaded.prevSales, prevRows);
		// prevSources está completo aqui: cada posição é a conta de mesma posição.
		const prevAccountOf = accountsOf(prevSourceRows);
		prevTotals = withSpend(
			buildTree(prevRows, prevSales, prevAccountOf).totals,
			effectiveSpend(prevComplete),
		);
	}

	const daily = dailySeries(daysOf(period), insightRows, sales, attributions).map(d =>
		spendNow.truncated ? { ...d, spend: spendNow.dailySpend.get(d.day) ?? 0 } : d,
	);

	return {
		accounts: loaded.accountOptions,
		archived: archived.length ? { nodes: archived, totals: sumMetrics(archived) } : null,
		campaignAccount,
		currency: viewCurrency,
		daily,
		dailyAvailable: insightRows.some(r => r.date !== null) || spendNow.dailySpend.size > 0,
		detail: { incomplete: spendNow.incomplete, truncated: spendNow.truncated },
		metaData,
		period,
		prevTotals,
		results: results.map(r => ({
			adAccountId: r.adAccountId,
			currency: r.currency,
			fetchedAt: r.fetchedAt,
			label: r.label,
			notice: r.notice,
			stale: r.stale,
			usagePct: r.usagePct,
		})),
		salesInPeriod: sales.length,
		salesWithCampaignUtm: sales.filter(s => s.utmCampaign || s.utmContent || s.utmTerm).length,
		selected,
		structure: {
			notices: structures.flatMap((s, i) =>
				s.notice
					? [{ adAccountId: accounts[i].adAccountId, label: accounts[i].label, notice: s.notice }]
					: [],
			),
			truncated: structures.some(s => s.structure?.truncated),
		},
		testExcluded: excluded,
		timeZone: tz,
		totals,
		tree: current,
		unattributed: selected ? null : unattributed,
		zones: zoneNotes(
			accounts.map((a, i) => ({ label: a.label, timeZone: structures[i].structure?.timeZone ?? null })),
			tz,
		),
	};
}
