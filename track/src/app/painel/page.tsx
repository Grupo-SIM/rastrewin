import {
	ActivityIcon,
	BanknoteIcon,
	CoinsIcon,
	PercentIcon,
	PlugIcon,
	ShoppingBagIcon,
	TrendingUpIcon,
	UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { Funnel } from "@/components/charts/funnel";
import { RankedBars } from "@/components/charts/ranked-bars";
import { TrendChart } from "@/components/charts/trend-chart";
import {
	AdAccountFilter,
	AffiliateFilter,
	FiltersBar,
	FiltersProvider,
	PendingArea,
} from "@/components/dashboard/filters";
import { TestExcludedNote } from "@/components/dashboard/test-excluded-note";
import { EmptyState } from "@/components/empty-state";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { ConfigButton } from "@/components/shell/config-button";
import { Skeleton } from "@/components/ui/skeleton";
import { roas } from "@/lib/campaigns/build";
import { type AdSpend, getAdSpend } from "@/lib/campaigns/query";
import { isAdmin } from "@/lib/dal";
import type { SearchParams } from "@/lib/dashboard/context";
import {
	delta,
	formatDayLong,
	formatDayRangeShort,
	formatDayShort,
	formatInt,
	formatMoney,
	formatPct,
	formatRoas,
	ratio,
} from "@/lib/dashboard/format";
import { getOverview } from "@/lib/dashboard/overview";
import { type Period, previousDays } from "@/lib/dashboard/period";
import { safeErrorMessage } from "@/lib/errors";

export const metadata: Metadata = { title: "Visão geral" };

export default function VisaoGeralPage({ searchParams }: PageProps<"/painel">) {
	return (
		<div className="flex flex-col gap-6">
			<PageHeader title="Visão geral" description="Usuários, eventos e conversões do período." />
			<Suspense fallback={<PageSkeleton />}>
				<OverviewContent searchParams={searchParams} />
			</Suspense>
		</div>
	);
}

async function OverviewContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
	const sp = await searchParams;
	const d = await getOverview(sp);
	const { kpis, funnel, currency } = d;
	/** Em "Máximo" não há período anterior: os cartões não mostram a variação. */
	const cmp = <T,>(x: T) => (d.period.compare ? x : undefined);
	const prev = previousDays(d.period);
	const conv = ratio(kpis.purchases, kpis.users);
	const convPrev = ratio(kpis.purchasesPrev, kpis.usersPrev);
	// Com uma conta escolhida, a venda segue a UTM dela e as visitas, as delas: quem comprou em outro
	// aparelho pode ter a venda na conta e as visitas em outra origem.
	const outsideReason = d.adAccounts.selected
		? "sem ligação com um visitante, sem checkout registrado ou com a visita em outra origem"
		: "sem ligação com um visitante ou sem checkout registrado";
	const steps = [
		{ label: "Visitou", value: funnel.visited },
		{ label: "Checkout", value: funnel.checkout },
		{ label: "Comprou", value: funnel.purchased },
	];

	return (
		<FiltersProvider>
			<div className="flex flex-col gap-4">
				<FiltersBar>
					<AdAccountFilter options={d.adAccounts.options} />
					<AffiliateFilter options={d.affiliates} />
				</FiltersBar>
				<p className="text-muted-foreground text-xs">
					{d.period.label}
					{/* No personalizado o nome já traz as datas */}
					{d.period.key !== "custom" && ` · ${formatDayRangeShort(d.period)}`}
					{prev && ` · comparado com ${formatDayRangeShort(prev)}`}
				</p>
				<TestExcludedNote data={d.testExcluded} searchParams={sp} />
				<PendingArea className="flex flex-col gap-4">
					{!d.hasAnyData && (
						<EmptyState
							icon={PlugIcon}
							title="Nenhum dado ainda"
							description="Instale o script no site e cadastre os sites autorizados para começar a ver visitantes e eventos aqui."
						>
							<ConfigButton />
						</EmptyState>
					)}

					<section aria-label="Indicadores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<KpiCard
							label="Usuários únicos"
							value={formatInt(kpis.users)}
							icon={UsersIcon}
							info="Visitantes diferentes (trck_user_id) com algum evento no período."
							delta={cmp({ value: delta(kpis.users, kpis.usersPrev) })}
						/>
						<KpiCard
							label="Eventos"
							value={formatInt(kpis.events)}
							icon={ActivityIcon}
							tone="cyan"
							info="Todos os eventos registrados no período (PageView, Lead, InitiateCheckout…)."
							delta={cmp({ value: delta(kpis.events, kpis.eventsPrev) })}
						/>
						<KpiCard
							label="Compras"
							value={formatInt(kpis.purchases)}
							icon={ShoppingBagIcon}
							tone="amber"
							info="Vendas novas aprovadas (ou em mediação) pela data da venda. Renovações não contam: entram só na Receita."
							delta={cmp({ value: delta(kpis.purchases, kpis.purchasesPrev) })}
						/>
						<KpiCard
							label="Conversão"
							value={formatPct(conv)}
							icon={PercentIcon}
							info="Compras (vendas novas) ÷ usuários únicos do período."
							delta={cmp({
								value: delta(conv, convPrev),
							})}
						/>
					</section>

					<section aria-label="Investimento" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
						<KpiCard
							className="col-span-2 lg:col-span-1"
							label="Receita"
							value={formatMoney(kpis.revenue, currency)}
							icon={BanknoteIcon}
							tone="cyan"
							info="Soma do valor bruto pago no período: vendas novas e renovações (é todo o dinheiro que entrou)."
							hint={
								kpis.renewalRevenue > 0
									? `Inclui ${formatMoney(kpis.renewalRevenue, currency)} de renovações`
									: undefined
							}
							delta={cmp({ value: delta(kpis.revenue, kpis.revenuePrev) })}
						/>
						{/* Gasto vem da Meta: carrega à parte para nunca atrasar o resto da página. */}
						<Suspense fallback={<SpendSkeleton />}>
							<SpendCards
								period={d.period}
								timeZone={d.timeZone}
								currency={currency}
								revenue={kpis.revenueNew}
								revenuePrev={kpis.revenueNewPrev}
								conta={d.adAccounts.selected}
								affiliateFiltered={d.affiliateFilter !== null}
							/>
						</Suspense>
					</section>

					<div className="grid gap-4 lg:grid-cols-2">
						<ChartCard
							title="Funil"
							description="Pessoas que visitaram → foram ao checkout → compraram, no período."
							table={{
								columns: [
									{ key: "etapa", label: "Etapa" },
									{ align: "right", key: "pessoas", label: "Pessoas" },
									{ align: "right", key: "etapa_ant", label: "% da etapa anterior" },
									{ align: "right", key: "topo", label: "% do topo" },
								],
								rows: steps.map((s, i) => ({
									etapa: s.label,
									etapa_ant: i === 0 ? "—" : formatPct(ratio(s.value, steps[i - 1].value)),
									pessoas: formatInt(s.value),
									topo: formatPct(ratio(s.value, steps[0].value)),
								})),
							}}
							footer={
								funnel.outsideFunnel > 0
									? `${formatInt(funnel.outsideFunnel)} compra(s) do período ficaram fora do funil (${outsideReason}).`
									: undefined
							}
						>
							<Funnel steps={steps} />
						</ChartCard>

						<ChartCard
							title="Eventos por tipo"
							description="Quantidade de cada evento no período."
							table={{
								columns: [
									{ key: "evento", label: "Evento" },
									{ align: "right", key: "qtd", label: "Quantidade" },
								],
								rows: d.eventsByType.map(e => ({ evento: e.label, qtd: formatInt(e.value) })),
							}}
						>
							{/* 20 tipos e, se houver mais, "Mostrar mais": nenhum tipo fica de fora. */}
							<RankedBars
								items={d.eventsByType}
								color="var(--viz-1)"
								max={20}
								moreNoun="tipos"
							/>
						</ChartCard>
					</div>

					<ChartCard
						title="Origens dos visitantes"
						description="Pessoas únicas do período por origem: a UTM quando houver; sem UTM, o site de onde vieram na primeira visita (Google, Instagram...)."
						table={{
							columns: [
								{ key: "origem", label: "Origem" },
								{ align: "right", key: "pessoas", label: "Pessoas" },
							],
							rows: d.origins.map(o => ({ origem: o.label, pessoas: formatInt(o.value) })),
						}}
					>
						<RankedBars items={d.origins} color="var(--viz-1)" />
					</ChartCard>

					<div className="grid gap-4 lg:grid-cols-2">
						<ChartCard
							title="Usuários únicos por dia"
							table={{
								columns: [
									{ key: "dia", label: "Dia" },
									{ align: "right", key: "v", label: "Usuários" },
								],
								rows: d.usersByDay.map(p => ({
									dia: formatDayShort(p.day),
									v: formatInt(p.value),
								})),
							}}
						>
							<TrendChart data={d.usersByDay} label="Usuários únicos" color="var(--viz-1)" />
						</ChartCard>
						<ChartCard
							title="Receita por dia"
							table={{
								columns: [
									{ key: "dia", label: "Dia" },
									{ align: "right", key: "v", label: "Receita" },
								],
								rows: d.revenueByDay.map(p => ({
									dia: formatDayShort(p.day),
									v: formatMoney(p.value, currency),
								})),
							}}
						>
							<TrendChart
								data={d.revenueByDay}
								label="Receita"
								kind="money"
								currency={currency}
								color="var(--viz-2)"
							/>
						</ChartCard>
					</div>
				</PendingArea>
			</div>
		</FiltersProvider>
	);
}

function SpendSkeleton() {
	return (
		<>
			<Skeleton className="h-full min-h-28 rounded-xl" aria-label="Carregando gasto" />
			<Skeleton className="h-full min-h-28 rounded-xl" aria-label="Carregando ROAS" />
		</>
	);
}

/** "da CA #001" · "das contas CA #001 e CA #002" */
function missingAccounts(labels: string[]): string {
	return labels.length === 1
		? `da ${labels[0]}`
		: `das contas ${new Intl.ListFormat("pt-BR").format(labels)}`;
}

async function SpendCards({
	period,
	timeZone,
	currency,
	revenue,
	revenuePrev,
	conta,
	affiliateFiltered,
}: {
	period: Period;
	timeZone: string;
	currency: string;
	revenue: number;
	revenuePrev: number;
	/** Conta escolhida no filtro (null = todas): o gasto é só dela. */
	conta: string | null;
	affiliateFiltered: boolean;
}) {
	let ads: AdSpend;
	try {
		ads = await getAdSpend(period, timeZone, conta);
	} catch (err) {
		unstable_rethrow(err);
		console.error("[visão geral] gasto da Meta:", safeErrorMessage(err));
		ads = {
			configured: true,
			firstDay: null,
			half: false,
			impressions: null,
			incomplete: false,
			landingPageViews: null,
			linkClicks: null,
			missing: [],
			noSpend: false,
			notice: "Não foi possível consultar a Meta agora.",
			prevSpend: null,
			spend: null,
			zones: [],
		};
	}
	const { spend, prevSpend } = ads;
	const partial = ads.missing.length > 0 || ads.half;
	const hint = !ads.configured
		? (await isAdmin())
			? "Cadastre a conta de anúncios em Configurações."
			: "Nenhuma conta de anúncios cadastrada. Peça a um administrador."
		: spend === null
			? (ads.notice ?? "Sem dados da Meta ainda.")
			: ads.half
				? "Parcial: consultado antes do fim do período. Recarregue em alguns segundos."
				: partial
					? `Parcial: sem dados ${missingAccounts(ads.missing)}.`
					: ads.incomplete
						? "Incompleto: a Meta cortou o detalhe. Veja a aba Campanhas."
						: period.key === "max" && ads.firstDay
							? `Desde ${formatDayLong(ads.firstDay)} (primeiro gasto na Meta)`
							: undefined;
	const zoneHint = ads.zones.map(z => `${z.short}.`).join(" ");
	const affiliateHint = affiliateFiltered
		? "Filtro de afiliado: a receita é filtrada, o gasto da Meta não (não se divide por afiliado)."
		: null;
	const roasHint = ads.noSpend
		? "Sem gasto para comparar."
		: [partial ? "Gasto parcial: o ROAS pode estar acima do real." : null, affiliateHint]
				.filter(Boolean)
				.join(" ") || undefined;
	const r = spend === null ? null : roas({ revenue, spend });
	const rPrev = prevSpend === null ? null : roas({ revenue: revenuePrev, spend: prevSpend });
	const compare = period.compare && spend !== null && prevSpend !== null;

	return (
		<>
			<KpiCard
				label="Gasto"
				value={spend === null ? "—" : formatMoney(spend, currency)}
				icon={CoinsIcon}
				tone="amber"
				info={`Investimento nos anúncios segundo a Meta (${conta ? "só da conta escolhida" : "todas as contas ligadas no painel"}). Atualiza a cada 1 h quando o período inclui hoje.`}
				hint={
					[hint, spend !== null && !partial ? zoneHint : null].filter(Boolean).join(" ") ||
					undefined
				}
				warn={partial}
				delta={compare ? { goodWhenUp: false, value: delta(spend, prevSpend) } : undefined}
			/>
			<KpiCard
				label="ROAS"
				value={formatRoas(r)}
				icon={TrendingUpIcon}
				info="Receita das vendas novas ÷ gasto (renovações não entram). Inclui vendas novas que não vieram de anúncio; o ROAS só das campanhas fica na aba Campanhas."
				hint={roasHint}
				warn={partial}
				delta={compare && r !== null && rPrev !== null ? { value: delta(r, rPrev) } : undefined}
			/>
		</>
	);
}
