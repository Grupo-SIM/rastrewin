import assert from "node:assert/strict";
import { test } from "node:test";
import {
	biggestLosses,
	CARD_STEPS,
	costPer,
	emptyCounts,
	formatDuration,
	funnelByCampaign,
	funnelTabHref,
	JOURNEY_GROUPS,
	type PersonUtmRow,
	STEP_KEYS,
} from "./funnel-steps";

test("etapas: card e jornada só usam chaves conhecidas, na ordem do funil", () => {
	const order = (keys: string[]) => keys.map(k => STEP_KEYS.indexOf(k as never));
	const card = order(CARD_STEPS.map(s => s.key));
	assert.ok(card.every(i => i >= 0));
	assert.deepEqual(
		card,
		[...card].sort((a, b) => a - b),
	);
	const journey = order(JOURNEY_GROUPS.flatMap(g => g.steps.map(s => s.key)));
	assert.deepEqual(
		journey,
		STEP_KEYS.map((_, i) => i),
	);
	assert.equal(CARD_STEPS[2].label, "Landing Page");
	assert.deepEqual(
		Object.values(emptyCounts()),
		STEP_KEYS.map(() => 0),
	);
});

test("biggestLosses: maior perda em pessoas e em %, separadas", () => {
	// 142 → 36 (perde 106, 25%) · 18 → 2 (perde 16, 11%)
	const rows = [
		{ prev: null, value: 142 },
		{ prev: 142, value: 36 },
		{ prev: 36, value: 21 },
		{ prev: null, value: 18 },
		{ prev: 18, value: 2 },
	];
	assert.deepEqual(biggestLosses(rows), { count: 1, pct: 4 });
});

test("biggestLosses: etapa anterior pequena ou sem perda não conta", () => {
	assert.deepEqual(
		biggestLosses([
			{ prev: null, value: 5 },
			{ prev: 5, value: 1 },
			{ prev: 20, value: 25 },
			{ prev: 20, value: 20 },
		]),
		{ count: null, pct: null },
	);
	// a mesma etapa pode ser as duas
	assert.deepEqual(
		biggestLosses([
			{ prev: 100, value: 10 },
			{ prev: 10, value: 9 },
		]),
		{ count: 0, pct: 0 },
	);
});

test("costPer: sem gasto ou sem pessoas não há custo", () => {
	assert.equal(costPer(225.26, 2), 112.63);
	assert.equal(costPer(null, 10), null);
	assert.equal(costPer(100, 0), null);
});

test("formatDuration", () => {
	assert.equal(formatDuration(null), "—");
	assert.equal(formatDuration(25.4), "25s");
	assert.equal(formatDuration(60), "1min");
	assert.equal(formatDuration(224), "3min44s");
	assert.equal(formatDuration(65), "1min05s");
	assert.equal(formatDuration(7500), "2h05min");
});

const person = (
	id: string,
	campaign: string | null,
	steps: Partial<PersonUtmRow["steps"]>,
): PersonUtmRow => ({
	person: id,
	steps: { click: false, landing: false, play: false, signup: false, vsl: false, ...steps },
	utmCampaign: campaign,
	utmContent: null,
	utmTerm: null,
});

test("funnelByCampaign: pessoa conta uma vez por campanha; vendas pela UTM delas; sem campanha no fim", () => {
	const out = funnelByCampaign(
		[
			person("a", "X|1", { play: true, vsl: true }),
			person("a", "X|1", { click: true, vsl: true }),
			person("b", "X|1", { vsl: true }),
			person("c", "Y|2", { landing: true, vsl: true }),
			person("c", null, { landing: true }),
			person("d", "Y|2", { vsl: true }),
			person("e", "Y|2", { vsl: true }),
		],
		[{ utmCampaign: "Y|2", utmContent: null, utmTerm: null }],
		u => (u.utmCampaign ? (u.utmCampaign.split("|")[1] ?? null) : null),
	);
	assert.deepEqual(out, [
		{
			campaignId: "2",
			people: { click: 0, landing: 1, play: 0, signup: 0, vsl: 3 },
			purchases: 1,
		},
		{
			campaignId: "1",
			people: { click: 1, landing: 0, play: 1, signup: 0, vsl: 2 },
			purchases: 0,
		},
		{
			campaignId: null,
			people: { click: 0, landing: 1, play: 0, signup: 0, vsl: 0 },
			purchases: 0,
		},
	]);
});

test("funnelTabHref: leva período, conta e afiliado; nada mais", () => {
	assert.equal(funnelTabHref({}), "/painel/funil");
	assert.equal(
		funnelTabHref({
			afiliado: "UTW0r9sz",
			ate: "2026-12-11",
			conta: "123",
			de: "2026-12-07",
			periodo: "custom",
			tipo: "x",
		}),
		"/painel/funil?periodo=custom&de=2026-12-07&ate=2026-12-11&conta=123&afiliado=UTW0r9sz",
	);
	assert.equal(funnelTabHref({ periodo: ["7d", "30d"] }), "/painel/funil?periodo=7d");
});
