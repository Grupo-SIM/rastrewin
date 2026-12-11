import { FunnelIcon, MousePointerClickIcon, ShoppingBagIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { JourneyFunnel, type JourneyGroup, type JourneyRow } from "@/components/charts/journey-funnel";
import {
	AdAccountFilter,
	AffiliateFilter,
	FiltersBar,
	FiltersProvider,
	PendingArea,
} from "@/components/dashboard/filters";
import { TestExcludedNote } from "@/components/dashboard/test-excluded-note";
import { EmptyState } from "@/components/empty-state";
import { GlassCard } from "@/components/glass-card";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type AdFunnel, getAdFunnel, utmKey } from "@/lib/campaigns/query";
import type { SearchParams } from "@/lib/dashboard/context";
import { delta, formatDayRangeShort, formatInt, formatMoney, formatPct, ratio } from "@/lib/dashboard/format";
import { type FunnelView, getFunnel } from "@/lib/dashboard/funnel";
import {
	biggestLosses,
	CAMPAIGN_STEPS,
	costPer,
	formatDuration,
	funnelByCampaign,
	JOURNEY_GROUPS,
	STEP_KEYS,
} from "@/lib/dashboard/funnel-steps";
import { previousDays } from "@/lib/dashboard/period";
import { safeErrorMessage } from "@/lib/errors";

export const metadata: Metadata = { title: "Funil" };

export default function FunilPage({ searchParams }: PageProps<"/painel/funil">) {
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				title="Funil"
				description="A jornada do anúncio à compra, etapa por etapa, em pessoas."
			/>
			<Suspense fallback={<PageSkeleton />}>
				<FunnelContent searchParams={searchParams} />
			</Suspense>
		</div>
	);
}

async function FunnelContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
	const sp = await searchParams;
	const d = await getFunnel(sp);
	const prev = previousDays(d.period);
	const empty = STEP_KEYS.every(k => d.counts[k] === 0);
	return (
		<FiltersProvider>
			<div className="flex flex-col gap-4">
				<FiltersBar>
					<AdAccountFilter options={d.adAccounts.options} />
					<AffiliateFilter options={d.affiliates} />
				</FiltersBar>
				<p className="text-muted-foreground text-xs">
					{d.period.label}
					{d.period.key !== "custom" && ` · ${formatDayRangeShort(d.period)}`}
					{prev && ` · comparado com ${formatDayRangeShort(prev)}`}
				</p>
				<TestExcludedNote data={d.testExcluded} searchParams={sp} />
				<PendingArea className="flex flex-col gap-4">
					{empty ? (
						<EmptyState
							icon={FunnelIcon}
							title="Nenhuma etapa no período"
							description="As etapas aparecem aqui quando houver visitas na VSL ou na landing no período escolhido."
						/>
					) : (
						// Gasto e campanhas vêm da Meta: o resto não espera por ela além do necessário.
						<Suspense fallback={<FunnelBodySkeleton />}>
							<FunnelBody d={d} />
						</Suspense>
					)}
				</PendingArea>
			</div>
		</FiltersProvider>
	);
}

function FunnelBodySkeleton() {
	return (
		<div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando funil">
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{[0, 1, 2, 3].map(i => (
					<Skeleton key={i} className="min-h-28 rounded-xl" />
				))}
			</div>
			<Skeleton className="min-h-[36rem] rounded-xl" />
		</div>
	);
}

/** Bloco Anúncio: cinza, para não parecer uma etapa medida pelo track. */
const META_COLOR = "color-mix(in oklab, var(--muted-foreground) 55%, transparent)";
const GROUP_COLORS = ["var(--viz-fun-2)", "var(--viz-fun-4)", "var(--viz-fun-6)"];

async function FunnelBody({ d }: { d: FunnelView }) {
	const { counts: c, currency } = d;
	let ads: AdFunnel | null = null;
	let metaError: string | null = null;
	try {
		ads = await getAdFunnel(d.period, d.timeZone, d.adAccounts.selected, [
			...d.campaign.people,
			...d.campaign.sales,
		]);
	} catch (err) {
		unstable_rethrow(err);
		console.error("[funil] Meta:", safeErrorMessage(err));
		metaError = "Não foi possível consultar a Meta agora.";
	}
	// O gasto não é separado por afiliado: com o filtro, nada da Meta (mesma regra do ROAS da Visão geral).
	const affiliate = d.affiliateFilter !== null;
	const meta = affiliate ? null : (ads?.ads ?? null);
	const spend = meta?.spend ?? null;

	// ---------------------------------------------------------------- jornada
	const trackGroups = JOURNEY_GROUPS.map((g, gi) => ({
		...g,
		color: GROUP_COLORS[gi] ?? GROUP_COLORS[0],
		rows: g.steps.map((s, i) => ({
			cost: costPer(spend, c[s.key]),
			fromPrev: i === 0 ? null : ratio(c[s.key], c[g.steps[i - 1].key]),
			hint: s.hint,
			label: s.label,
			prev: i === 0 ? null : c[g.steps[i - 1].key],
			value: c[s.key],
		})),
		tag: g.tag ?? (gi === 0 ? d.pages.vsl : gi === 1 ? d.pages.landing : null),
	}));
	const flat = trackGroups.flatMap(g => g.rows);
	const losses = biggestLosses(flat);
	const lossOf = (row: (typeof flat)[number]): JourneyRow["loss"] => {
		const i = flat.indexOf(row);
		if (i === losses.count && i === losses.pct) return "both";
		if (i === losses.count) return "count";
		if (i === losses.pct) return "pct";
		return undefined;
	};
	const trackMax = Math.max(0, ...flat.map(r => r.value));
	const impressions = meta?.impressions ?? null;
	const clicks = meta?.linkClicks ?? null;
	const lpv = meta?.landingPageViews ?? null;
	const metaGroup: JourneyGroup = {
		color: META_COLOR,
		max: impressions ?? 0,
		rows: [
			{ cost: null, fromPrev: null, label: "Impressões", value: impressions },
			{
				cost: clicks === null ? null : costPer(spend, clicks),
				fromPrev: impressions === null || clicks === null ? null : ratio(clicks, impressions),
				label: "Cliques no link",
				value: clicks,
			},
			{
				cost: lpv === null ? null : costPer(spend, lpv),
				fromPrev: clicks === null || lpv === null ? null : ratio(lpv, clicks),
				label: "Página carregou",
				value: lpv,
			},
		],
		tag: "números da Meta",
		title: "Anúncio",
	};
	const groups: JourneyGroup[] = [
		metaGroup,
		...trackGroups.map(g => ({
			color: g.color,
			max: trackMax,
			rows: g.rows.map(r => ({ ...r, loss: lossOf(r) })),
			tag: g.tag,
			title: g.title,
		})),
	];

	const metaNote = affiliate
		? "Com o filtro de afiliado, o bloco Anúncio e os custos ficam em branco: o gasto não é separado por afiliado."
		: (metaError ??
			(!ads?.ads.configured
				? "Nenhuma conta de anúncios ligada em Configurações: o bloco Anúncio e os custos ficam em branco."
				: (ads.ads.notice ??
					(ads.ads.missing.length
						? `Sem os dados da Meta de ${ads.ads.missing.join(", ")}: o gasto está parcial.`
						: clicks !== null && lpv === null
							? "“Página carregou” aparece quando os dados da Meta forem atualizados."
							: null))));

	// ---------------------------------------------------------------- cards do topo
	const p = d.prevCounts;
	const cmp = (now: number, before: number | undefined) =>
		p && before !== undefined ? { value: delta(now, before) } : undefined;
	const pending = Math.max(0, c.payment - c.purchase);

	// ---------------------------------------------------------------- por campanha
	const campaignRows = ads
		? funnelByCampaign(d.campaign.people, d.campaign.sales, u => ads.campaignByUtm.get(utmKey(u)) ?? null)
		: null;

	const t = d.times;
	const times: [string, number | null][] = [
		["Play → clique no botão", t.playToClick],
		["Chegou à landing → começou o formulário", t.landingToFormStart],
		["Chegou à landing → cadastro", t.landingToSignup],
		["Cadastro → pagamento", t.signupToPayment],
		["Tempo na landing (quem não se cadastrou)", t.landingStay],
	];

	return (
		<>
			<section aria-label="Indicadores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<KpiCard
					label="Pessoas na VSL"
					value={formatInt(c.vsl)}
					icon={UsersIcon}
					info="Pessoas diferentes que abriram a página da VSL (a página onde o vídeo é assistido) no período."
					delta={cmp(c.vsl, p?.vsl)}
				/>
				<KpiCard
					label="Clicaram no botão"
					value={formatInt(c.click)}
					icon={MousePointerClickIcon}
					tone="cyan"
					info="Pessoas que clicaram em “Quero conhecer” na VSL no período."
					hint={`${formatPct(ratio(c.click, c.vsl))} de quem entrou na VSL`}
					delta={cmp(c.click, p?.click)}
				/>
				<KpiCard
					label="Cadastros"
					value={formatInt(c.signup)}
					icon={UserPlusIcon}
					info="Pessoas que concluíram o cadastro na landing no período (primeiro cadastro do e-mail)."
					hint={
						costPer(spend, c.signup) === null
							? undefined
							: `${formatMoney(costPer(spend, c.signup) ?? 0, currency)} por cadastro`
					}
					delta={cmp(c.signup, p?.signup)}
				/>
				<KpiCard
					label="Compras"
					value={formatInt(c.purchase)}
					icon={ShoppingBagIcon}
					tone="amber"
					info="Vendas novas aprovadas (ou em mediação) no período, como o card Compras da Visão geral. Renovações não contam."
					hint={pending ? `${formatInt(pending)} geraram pagamento sem comprar` : undefined}
					delta={cmp(c.purchase, p?.purchase)}
				/>
			</section>

			<ChartCard
				title="Jornada completa"
				description="Quantas pessoas chegaram a cada etapa no período, na ordem em que acontecem."
				table={{
					columns: [
						{ key: "bloco", label: "Bloco" },
						{ key: "etapa", label: "Etapa" },
						{ align: "right", key: "pessoas", label: "Pessoas" },
						{ align: "right", key: "ant", label: "% da etapa anterior" },
						{ align: "right", key: "custo", label: "Custo por pessoa" },
					],
					rows: groups.flatMap(g =>
						g.rows.map(r => ({
							ant: formatPct(r.fromPrev),
							bloco: g.title,
							custo: r.cost === null ? "—" : formatMoney(r.cost, currency),
							etapa: r.label,
							pessoas: r.value === null ? "—" : formatInt(r.value),
						})),
					),
				}}
				footer={
					<>
						Cada etapa conta as pessoas únicas que fizeram a ação no período, sem exigir a etapa
						anterior; por isso uma etapa pode passar de 100%. Custo por pessoa = gasto da Meta no
						período ÷ pessoas da etapa.
						{metaNote && <span className="mt-1 block">{metaNote}</span>}
					</>
				}
			>
				<JourneyFunnel groups={groups} currency={currency} />
			</ChartCard>

			<div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
				<GlassCard>
					<CardHeader>
						<CardTitle className="font-semibold">Tempo entre etapas</CardTitle>
						<CardDescription className="mt-1">
							Mediana entre a primeira vez de cada pessoa em cada etapa, no período.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<dl className="flex flex-col">
							{times.map(([label, s]) => (
								<div
									key={label}
									className="flex items-baseline justify-between gap-4 border-b py-2.5 text-sm last:border-0"
								>
									<dt>{label}</dt>
									<dd className="num font-semibold">{formatDuration(s)}</dd>
								</div>
							))}
						</dl>
						<p className="text-muted-foreground mt-3 text-xs">
							“—” quando menos de 2 pessoas fizeram as duas etapas.
						</p>
					</CardContent>
				</GlassCard>

				<GlassCard className="min-w-0">
					<CardHeader>
						<CardTitle className="font-semibold">Por campanha</CardTitle>
						<CardDescription className="mt-1">
							Pessoas em cada etapa pela campanha do anúncio, com a mesma regra da aba
							Campanhas. Quem veio por mais de uma campanha aparece em mais de uma linha.
						</CardDescription>
					</CardHeader>
					<CardContent>
						{campaignRows === null ? (
							<p className="text-muted-foreground text-sm">
								Sem os dados da Meta não dá para ligar as visitas às campanhas agora.
							</p>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full min-w-[40rem] text-sm">
									<thead>
										<tr className="text-muted-foreground border-b text-xs">
											<th scope="col" className="py-2 pr-2 text-left font-medium">
												Campanha
											</th>
											<th scope="col" className="px-2 py-2 text-right font-medium">
												Gasto
											</th>
											{(
												[
													"VSL",
													"Play",
													"Botão",
													"Landing",
													"Cadastro",
													"Compra",
												] as const
											).map(h => (
												<th
													key={h}
													scope="col"
													className="px-2 py-2 text-right font-medium"
												>
													{h}
												</th>
											))}
										</tr>
									</thead>
									<tbody>
										{campaignRows.map(r => {
											const camp = r.campaignId
												? ads?.campaigns.get(r.campaignId)
												: undefined;
											return (
												<tr
													key={r.campaignId ?? "sem"}
													className="border-b last:border-0"
												>
													<td className="py-2 pr-2">
														{r.campaignId === null
															? "Sem campanha"
															: (camp?.name ?? r.campaignId)}
														<span className="text-muted-foreground block text-xs">
															{r.campaignId === null
																? "direto, orgânico ou UTM sem ID"
																: (camp?.status ?? "")}
														</span>
													</td>
													<td className="num px-2 py-2 text-right whitespace-nowrap">
														{affiliate || !camp
															? "—"
															: formatMoney(camp.spend, currency)}
													</td>
													{CAMPAIGN_STEPS.map(k => (
														<td key={k} className="num px-2 py-2 text-right">
															{formatInt(r.people[k])}
														</td>
													))}
													<td className="num px-2 py-2 text-right">
														{formatInt(r.purchases)}
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						)}
					</CardContent>
				</GlassCard>
			</div>
		</>
	);
}
