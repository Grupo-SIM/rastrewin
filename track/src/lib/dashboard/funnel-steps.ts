/*
 * Funil por etapa (aba Funil e card da Visão geral). Funções PURAS (testadas em funnel-steps.test.ts);
 * a consulta fica em funnel.ts.
 *
 * Regra única (plano 0013, D1): cada etapa conta as pessoas únicas (trck_user_id) que fizeram aquela ação
 * no período, sem exigir a etapa anterior. Por isso uma etapa pode passar de 100% da anterior (ex.: um
 * anúncio que leva direto à landing). "Comprou" conta as vendas novas, como o card "Compras".
 */

export const STEP_KEYS = [
	"vsl",
	"play",
	"watched25",
	"unlock",
	"click",
	"landing",
	"plans",
	"form",
	"formStart",
	"signup",
	"checkout",
	"payment",
	"purchase",
] as const;
export type StepKey = (typeof STEP_KEYS)[number];
export type StepCounts = Record<StepKey, number>;

export const emptyCounts = (): StepCounts => Object.fromEntries(STEP_KEYS.map(k => [k, 0])) as StepCounts;

export interface StepDef {
	key: StepKey;
	label: string;
	hint?: string;
}

/** Card "Funil" da Visão geral (versão C aprovada em 11/12/2026). */
export const CARD_STEPS: StepDef[] = [
	{ key: "vsl", label: "VSL" },
	{ key: "play", label: "Play" },
	{ key: "landing", label: "Landing Page" },
	{ key: "signup", label: "Cadastro" },
	{ hint: "Pix ou cartão", key: "payment", label: "Pagamento" },
	{ key: "purchase", label: "Comprou" },
];

/** Blocos da "Jornada completa" medidos pelo track (o bloco Anúncio vem da Meta, à parte). */
/** `tag`: etiqueta do bloco; a VSL e a landing usam a página mais vista do período (vem da consulta). */
export const JOURNEY_GROUPS: { title: string; tag?: string; steps: StepDef[] }[] = [
	{
		steps: [
			{ key: "vsl", label: "Entrou na VSL" },
			{ key: "play", label: "Deu play" },
			{ hint: "um quarto do vídeo", key: "watched25", label: "Assistiu 25%" },
			{ hint: "assistiu até o botão aparecer", key: "unlock", label: "Liberou o botão" },
			{ hint: "“Quero conhecer”", key: "click", label: "Clicou no botão" },
		],
		title: "VSL",
	},
	{
		steps: [
			{ key: "landing", label: "Chegou à landing" },
			{ key: "plans", label: "Viu os planos" },
			{ key: "form", label: "Chegou ao formulário" },
			{ hint: "tocou em algum campo", key: "formStart", label: "Começou a preencher" },
		],
		title: "Landing",
	},
	{
		steps: [
			{ key: "signup", label: "Concluiu o cadastro" },
			{ key: "checkout", label: "Foi ao checkout" },
			{ key: "payment", label: "Gerou Pix ou tentou cartão" },
			{ hint: "vendas novas, sem renovações", key: "purchase", label: "Comprou" },
		],
		tag: "SimIntPay",
		title: "Cadastro e pagamento",
	},
];

/** Link para a aba Funil com o período, a conta e o afiliado da página atual. */
export function funnelTabHref(sp: Record<string, string | string[] | undefined>): string {
	const next = new URLSearchParams();
	for (const key of ["periodo", "de", "ate", "conta", "afiliado"]) {
		const v = sp[key];
		const value = Array.isArray(v) ? v[0] : v;
		if (value) next.set(key, value);
	}
	const qs = next.toString();
	return qs ? `/painel/funil?${qs}` : "/painel/funil";
}

export interface StepRow {
	value: number;
	/** Valor da etapa anterior do mesmo bloco; null na primeira etapa do bloco. */
	prev: number | null;
}

/** Só uma etapa anterior com pelo menos isto de pessoas pode ser "maior perda" (1 pessoa não é perda). */
export const MIN_PREV_FOR_LOSS = 10;

/**
 * Índices das etapas com a maior perda em pessoas (`count`) e com o menor % da etapa anterior (`pct`).
 * Só entram etapas com etapa anterior de MIN_PREV_FOR_LOSS pessoas ou mais e que perderam alguém.
 */
export function biggestLosses(rows: StepRow[]): { count: number | null; pct: number | null } {
	let count: number | null = null;
	let pct: number | null = null;
	rows.forEach((r, i) => {
		if (r.prev === null || r.prev < MIN_PREV_FOR_LOSS || r.value >= r.prev) return;
		const lost = r.prev - r.value;
		const share = r.value / r.prev;
		if (count === null || lost > (rows[count].prev ?? 0) - rows[count].value) count = i;
		if (pct === null || share < rows[pct].value / (rows[pct].prev ?? 1)) pct = i;
	});
	return { count, pct };
}

/** Custo por pessoa: null sem gasto conhecido ou sem pessoas. */
export function costPer(spend: number | null, people: number): number | null {
	return spend === null || people <= 0 ? null : spend / people;
}

/** Segundos → "25s", "1min", "3min44s", "2h05min". null → "—". */
export function formatDuration(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds)) return "—";
	const s = Math.max(0, Math.round(seconds));
	if (s < 60) return `${s}s`;
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	if (h) return `${h}h${String(m).padStart(2, "0")}min`;
	const rest = s % 60;
	return rest ? `${m}min${String(rest).padStart(2, "0")}s` : `${m}min`;
}

/** Etapas da tabela "Por campanha". */
export const CAMPAIGN_STEPS = ["vsl", "play", "click", "landing", "signup"] as const;
export type CampaignStep = (typeof CAMPAIGN_STEPS)[number];

/** Pessoa × UTMs dos eventos dela no período, com as etapas que fez com essas UTMs. */
export interface PersonUtmRow {
	person: string;
	utmCampaign: string | null;
	utmTerm: string | null;
	utmContent: string | null;
	steps: Record<CampaignStep, boolean>;
}

export interface CampaignFunnelRow {
	/** null = "Sem campanha" (direto, orgânico, UTM sem ID conhecido). */
	campaignId: string | null;
	people: Record<CampaignStep, number>;
	purchases: number;
}

/**
 * Pessoas por campanha em cada etapa. `campaignOf` liga as UTMs à campanha (a mesma regra de Campanhas);
 * a mesma pessoa conta uma vez por campanha, e quem veio por duas campanhas conta nas duas. Vendas
 * (`sales`) vão pela campanha das UTMs da própria venda. Ordenado por pessoas na VSL; "Sem campanha" no fim.
 */
export function funnelByCampaign(
	people: PersonUtmRow[],
	sales: { utmCampaign: string | null; utmTerm: string | null; utmContent: string | null }[],
	campaignOf: (utm: {
		utmCampaign: string | null;
		utmTerm: string | null;
		utmContent: string | null;
	}) => string | null,
): CampaignFunnelRow[] {
	const sets = new Map<string | null, Record<CampaignStep, Set<string>>>();
	const purchases = new Map<string | null, number>();
	const bucket = (id: string | null) => {
		let b = sets.get(id);
		if (!b) {
			b = Object.fromEntries(CAMPAIGN_STEPS.map(k => [k, new Set<string>()])) as Record<
				CampaignStep,
				Set<string>
			>;
			sets.set(id, b);
		}
		return b;
	};
	for (const p of people) {
		const b = bucket(campaignOf(p));
		for (const k of CAMPAIGN_STEPS) if (p.steps[k]) b[k].add(p.person);
	}
	for (const s of sales) {
		const id = campaignOf(s);
		bucket(id);
		purchases.set(id, (purchases.get(id) ?? 0) + 1);
	}
	return [...sets.entries()]
		.map(([campaignId, b]) => ({
			campaignId,
			people: Object.fromEntries(CAMPAIGN_STEPS.map(k => [k, b[k].size])) as Record<
				CampaignStep,
				number
			>,
			purchases: purchases.get(campaignId) ?? 0,
		}))
		.filter(r => r.purchases > 0 || CAMPAIGN_STEPS.some(k => r.people[k] > 0))
		.sort((a, b) =>
			a.campaignId === null ? 1 : b.campaignId === null ? -1 : b.people.vsl - a.people.vsl,
		);
}
