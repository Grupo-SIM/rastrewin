import assert from "node:assert/strict";
import { test } from "node:test";
import {
	actionCount,
	attributePurchase,
	buildTree,
	cpa,
	dailySeries,
	effectiveSpend,
	indexInsights,
	type InsightRow,
	metaPurchase,
	parseUtmId,
	roas,
	type SalePurchase,
	unknownIds,
	utmName,
	withAccounts,
} from "./build";

const row = (o: Partial<InsightRow>): InsightRow => ({
	adId: "333333",
	adName: "Anúncio A1x",
	adsetId: "222222",
	adsetName: "Conjunto A1",
	campaignId: "111111",
	campaignName: "Campanha A",
	clicks: 50,
	date: "2026-05-10",
	impressions: 1000,
	linkClicks: 40,
	metaPurchases: 2,
	metaPurchaseValue: 194,
	spend: 100,
	...o,
});
const rows: InsightRow[] = [
	row({}),
	row({ adId: "333334", adName: "Anúncio A1y", date: "2026-05-11", spend: 50 }),
	row({ adId: "333335", adName: "Anúncio A2x", adsetId: "222223", adsetName: "Conjunto A2", spend: 30 }),
	row({
		adId: "666666",
		adName: "Anúncio B1",
		adsetId: "555555",
		adsetName: "Conjunto B1",
		campaignId: "444444",
		campaignName: "Campanha B",
		spend: 200,
	}),
];
const sale = (id: number, value: number, utm: Partial<SalePurchase>): SalePurchase => ({
	day: "2026-05-10",
	id,
	utmCampaign: null,
	utmContent: null,
	utmTerm: null,
	value,
	...utm,
});

test("extrai o ID do fim da UTM (nomes com '|', espaços, sem ID)", () => {
	assert.equal(parseUtmId("Black Friday|120201234567"), "120201234567");
	assert.equal(parseUtmId("A | B | 120201234567 "), "120201234567");
	assert.equal(parseUtmId("Campanha sem id"), null);
	assert.equal(parseUtmId("x|12"), null);
	assert.equal(parseUtmId(null), null);
	assert.equal(utmName("Campanha A|111111"), "campanha a");
	assert.equal(utmName("Campanha A"), "campanha a");
});

test("atribuição: anúncio > conjunto > campanha > nome; sem match = null", () => {
	const idx = indexInsights(rows);
	assert.deepEqual(
		attributePurchase(sale(1, 97, { utmCampaign: "x|444444", utmContent: "Anúncio A1x|333333" }), idx),
		{ adId: "333333", adsetId: "222222", campaignId: "111111", level: "ad" },
	);
	assert.equal(
		attributePurchase(sale(2, 97, { utmContent: "x|999999", utmTerm: "Conjunto A2|222223" }), idx).level,
		"adset",
	);
	assert.equal(
		attributePurchase(sale(3, 97, { utmCampaign: "Campanha B|444444" }), idx).campaignId,
		"444444",
	);
	assert.equal(attributePurchase(sale(4, 97, { utmCampaign: "campanha b" }), idx).campaignId, "444444");
	assert.equal(attributePurchase(sale(5, 97, { utmCampaign: "google" }), idx).level, null);
});

test("árvore: soma de baixo para cima, vendas no nível certo, ordenada por gasto", () => {
	const purchases = [
		sale(1, 100, { utmContent: "a|333333" }), // anúncio A1x
		sale(2, 50, { utmTerm: "c|222223" }), // só conjunto A2
		sale(3, 200, { utmCampaign: "Campanha B|444444" }), // só campanha B
		sale(4, 70, {}), // sem campanha
	];
	const { tree, totals, unattributed } = buildTree(rows, purchases);
	assert.deepEqual(
		tree.map(c => c.name),
		["Campanha B", "Campanha A"],
	); // B gastou 200 > A 180
	const a = tree[1];
	assert.equal(a.spend, 180);
	assert.equal(a.purchases, 2);
	assert.equal(a.revenue, 150);
	const a1 = a.children.find(s => s.id === "222222")!;
	assert.equal(a1.children.length, 2);
	assert.equal(a1.revenue, 100);
	const a2 = a.children.find(s => s.id === "222223")!;
	assert.equal(a2.revenue, 50); // venda só no conjunto
	assert.equal(a2.children[0].revenue, 0);
	assert.equal(tree[0].revenue, 200);
	assert.equal(totals.spend, 380);
	assert.equal(totals.revenue, 350);
	assert.deepEqual([unattributed.purchases, unattributed.revenue], [1, 70]);
});

test("ROAS e CPA lidam com zero", () => {
	assert.equal(roas({ revenue: 300, spend: 100 }), 3);
	assert.equal(roas({ revenue: 300, spend: 0 }), null);
	assert.equal(cpa({ purchases: 4, spend: 100 }), 25);
	assert.equal(cpa({ purchases: 0, spend: 100 }), null);
});

test("série diária e compras reportadas pela Meta", () => {
	const purchases = [
		sale(1, 100, { day: "2026-05-11", utmContent: "a|333333" }),
		sale(2, 30, { day: "2026-05-11" }),
	];
	const { attributions } = buildTree(rows, purchases);
	const s = dailySeries(["2026-05-10", "2026-05-11", "2026-05-12"], rows, purchases, attributions);
	assert.deepEqual(s, [
		{ day: "2026-05-10", revenue: 0, spend: 330 },
		{ day: "2026-05-11", revenue: 100, spend: 50 },
		{ day: "2026-05-12", revenue: 0, spend: 0 },
	]);
	assert.equal(
		metaPurchase([
			{ action_type: "link_click", value: "9" },
			{ action_type: "omni_purchase", value: "3" },
			{ action_type: "purchase", value: "3" },
		]),
		3,
	);
	assert.equal(metaPurchase(undefined), 0);
});

test("effectiveSpend: páginas carregadas somam; uma cópia antiga sem o número deixa null", () => {
	const lpv = effectiveSpend([
		{ rows: [row({ landingPageViews: 12 }), row({ landingPageViews: 5 })] },
		{
			accountTotals: {
				clicks: 0,
				daily: [],
				impressions: 0,
				landingPageViews: 30,
				linkClicks: 0,
				spend: 1,
			},
			rows: [],
			truncated: true,
		},
	]);
	assert.equal(lpv.landingPageViews, 47);
	assert.equal(effectiveSpend([{ rows: [row({ landingPageViews: 3 }), row({})] }]).landingPageViews, null);
});

test("actionCount: lê a ação pedida; sem ela, 0", () => {
	const list = [
		{ action_type: "link_click", value: "14" },
		{ action_type: "landing_page_view", value: "11" },
	];
	assert.equal(actionCount(list, "landing_page_view"), 11);
	assert.equal(actionCount(list, "purchase"), 0);
	assert.equal(actionCount(undefined, "landing_page_view"), 0);
});

test("effectiveSpend: sem corte soma as linhas por anúncio", () => {
	const s = effectiveSpend([
		{ rows: [row({ date: "2026-05-10", spend: 100 }), row({ date: "2026-05-11", spend: 50.255 })] },
	]);
	assert.equal(s.spend, 150.26);
	assert.equal(s.impressions, 2000);
	assert.deepEqual(
		[...s.dailySpend],
		[
			["2026-05-10", 100],
			["2026-05-11", 50.26],
		],
	);
	assert.deepEqual([s.truncated, s.incomplete], [false, false]);
});

test("effectiveSpend: detalhe cortado usa os totais da conta (sem misturar com as linhas)", () => {
	const totals = {
		clicks: 900,
		daily: [
			{ date: "2026-05-10", spend: 700 },
			{ date: "2026-05-11", spend: 300 },
		],
		impressions: 50_000,
		linkClicks: 800,
		spend: 1000,
	};
	const s = effectiveSpend([
		{ accountTotals: totals, rows: [row({ spend: 100 })], truncated: true },
		{ rows: [row({ date: "2026-05-11", spend: 25 })] }, // outra conta, completa
	]);
	assert.equal(s.spend, 1025);
	assert.equal(s.clicks, 950);
	assert.deepEqual(
		[...s.dailySpend],
		[
			["2026-05-10", 700],
			["2026-05-11", 325],
		],
	);
	assert.deepEqual([s.truncated, s.incomplete], [true, false]);
});

test("effectiveSpend: cortado e sem totais da conta fica marcado como incompleto", () => {
	const s = effectiveSpend([{ accountTotals: null, rows: [row({ spend: 100 })], truncated: true }]);
	assert.equal(s.spend, 100);
	assert.deepEqual([s.truncated, s.incomplete], [true, true]);
});

test("effectiveSpend: totais da conta são ignorados quando não houve corte", () => {
	const s = effectiveSpend([
		{
			accountTotals: { clicks: 0, daily: [], impressions: 0, linkClicks: 0, spend: 999 },
			rows: [row({ spend: 100 })],
			truncated: false,
		},
	]);
	assert.equal(s.spend, 100);
});

test("nome da campanha não leva a venda para outra conta", () => {
	const same = (campaignId: string) =>
		row({ adId: `${campaignId}9`, adsetId: `${campaignId}8`, campaignId });
	const accounts = new Map([
		["111111", "conta1"],
		["777777", "conta2"],
	]);
	const at = (s: SalePurchase, list: InsightRow[]) => attributePurchase(s, indexInsights(list, accounts));
	const utm = { utmCampaign: "Campanha A|111111" };

	// Vendo só a conta2: o ID é de campanha da conta1, então o nome igual não vale.
	assert.equal(at({ ...sale(1, 97, utm), adAccountId: "conta1" }, [same("777777")]).level, null);
	// Com as duas contas e ID sem entrega no período: entre nomes iguais, fica na conta da venda.
	const unknown = { ...sale(2, 97, { utmCampaign: "Campanha A|555555" }), adAccountId: "conta1" };
	for (const list of [
		[same("111111"), same("777777")],
		[same("777777"), same("111111")],
	])
		assert.equal(at(unknown, list).campaignId, "111111");
	// Sem conta conhecida (UTM só com o nome), continua valendo o nome.
	assert.equal(at(sale(3, 97, { utmCampaign: "Campanha A" }), [same("777777")]).campaignId, "777777");
	// Conta conhecida e campanha da mesma conta: continua valendo o nome.
	assert.equal(at({ ...unknown, adAccountId: "conta2" }, [same("777777")]).campaignId, "777777");
});

test("IDs da venda que nenhuma linha reconhece (para descobrir a conta)", () => {
	const idx = indexInsights(rows);
	assert.deepEqual(unknownIds([sale(1, 97, { utmContent: "a|333333" })], idx), []);
	assert.deepEqual(unknownIds([sale(2, 97, { utmCampaign: "google" })], idx), []);
	assert.deepEqual(
		unknownIds(
			[sale(3, 97, { utmCampaign: "x|999991", utmContent: "y|999992", utmTerm: "z|999993" })],
			idx,
		),
		["999992", "999993", "999991"],
	);
	const account = new Map([["999993", "conta1"]]);
	const s = sale(4, 97, { utmCampaign: "x|999991", utmTerm: "z|999993" });
	assert.equal(withAccounts([s], account)[0].adAccountId, "conta1");
	assert.equal(withAccounts([sale(5, 97, {})], account)[0].adAccountId, null);
});
