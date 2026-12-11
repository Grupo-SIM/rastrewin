import "server-only";
import { type SQL, sql } from "drizzle-orm";
import type { ReaderTx } from "@/db";
import {
	ACTIVE_SALE,
	type AdAccounts,
	adAccounts,
	type AdAccountsView,
	adAccountsView,
	affiliateFilter,
	type AffiliateOption,
	affiliateOptions,
	affiliateParam,
	notTest,
	num,
	rows,
	type SearchParams,
	type TestExcluded,
	testExcluded,
	withDashboard,
} from "./context";
import { emptyCounts, type PersonUtmRow, STEP_KEYS, type StepCounts } from "./funnel-steps";
import { pageKeySql } from "./page-url";
import type { Period } from "./period";

/*
 * Consulta do funil (aba Funil e card da Visão geral). Regras em funnel-steps.ts e no plano 0013.
 *
 * VSL × landing (D2), sem domínio fixo no código: páginas da VSL = as que já tiveram play de vídeo
 * (video_views.page_url, a mesma regra da taxa de play da aba Vídeos); landing = as demais páginas
 * rastreadas. Páginas comparadas por domínio + caminho (pageKeySql).
 *
 * Os parâmetros dos eventos (percent, button, section) vêm do custom_data enviado à Meta, como na jornada.
 */

const VSL_PAGES = sql`(select distinct ${pageKeySql(sql`page_url`)} from video_views where page_url is not null)`;
const CD = sql`l.payload_meta -> 'data' -> 0 -> 'custom_data'`;
const ON_VSL = sql`(${pageKeySql(sql`l.event_source_url`)} in ${VSL_PAGES})`;
/** Eventos que o servidor manda (webhook): a página deles não diz onde a pessoa estava. */
const SERVER_EVENTS = sql`('AddPaymentInfo', 'PixGerado', 'CartaoRecusado')`;

/** Condição de cada etapa sobre um evento `l` (alias de events_log). */
const STEP_SQL: Record<Exclude<(typeof STEP_KEYS)[number], "purchase">, SQL> = {
	checkout: sql`l.event_name = 'InitiateCheckout'`,
	click: sql`l.event_name = 'CTAClick' and ${CD} ->> 'button' = 'quero_conhecer'`,
	form: sql`l.event_name = 'SectionView' and ${CD} ->> 'section' = 'formulario'`,
	formStart: sql`l.event_name = 'RegistrationStart'`,
	landing: sql`l.event_name = 'PageView' and not ${ON_VSL}`,
	payment: sql`l.event_name = 'AddPaymentInfo'`,
	plans: sql`l.event_name = 'ViewContent'`,
	play: sql`l.event_name = 'VSLStart'`,
	signup: sql`l.event_name = 'CompleteRegistration'`,
	unlock: sql`l.event_name = 'VSLCTAUnlock'`,
	vsl: sql`l.event_name = 'PageView' and ${ON_VSL}`,
	watched25: sql`l.event_name = 'VSLProgress' and (case when ${CD} ->> 'percent' ~ '^[0-9]+(\\.[0-9]+)?$'
    then (${CD} ->> 'percent')::numeric end) >= 25`,
};
const STEP_EVENTS = sql`('PageView', 'VSLStart', 'VSLProgress', 'VSLCTAUnlock', 'CTAClick', 'ViewContent',
  'SectionView', 'RegistrationStart', 'CompleteRegistration', 'InitiateCheckout', 'AddPaymentInfo')`;

interface Filters {
	ev: SQL;
	pu: SQL;
}

/** Filtros de afiliado, conta e teste, para events_log `l` e purchases `p`. */
function filtersOf(sp: SearchParams, acc: AdAccounts): Filters {
	return {
		ev: sql`${affiliateFilter(sp, "l.affiliate_code")} and ${acc.filter("l")} and ${notTest("l.trck_user_id")}`,
		pu: sql`${affiliateFilter(sp, "p.affiliate_code")} and ${acc.filter("p")} and ${notTest("p.trck_user_id")}`,
	};
}

const sale = (start: Date, end: Date) => sql`p.status in ${ACTIVE_SALE} and not p.is_renewal
  and coalesce(p.occurred_at, p.created_at) >= ${start} and coalesce(p.occurred_at, p.created_at) < ${end}`;

/** Pessoas de cada etapa no intervalo (uma consulta, sobre o índice events_log (event_name, created_at)). */
export async function funnelCounts(
	tx: ReaderTx,
	sp: SearchParams,
	acc: AdAccounts,
	start: Date,
	end: Date,
): Promise<StepCounts> {
	const f = filtersOf(sp, acc);
	const steps = Object.entries(STEP_SQL).map(
		([key, cond]) => sql`count(distinct l.trck_user_id) filter (where ${cond}) as ${sql.identifier(key)}`,
	);
	const [r] = await rows<Record<string, unknown>>(
		tx,
		sql`
      select ${sql.join(steps, sql`, `)},
        (select count(*) from purchases p where ${sale(start, end)} and ${f.pu}) as purchase
      from events_log l
      where l.event_name in ${STEP_EVENTS} and l.created_at >= ${start} and l.created_at < ${end} and ${f.ev}`,
	);
	const out = emptyCounts();
	for (const k of STEP_KEYS) out[k] = num(r?.[k]);
	return out;
}

export interface FunnelTimes {
	/** Mediana em segundos e quantas pessoas têm o par (null quando menos de 2). */
	playToClick: number | null;
	landingToFormStart: number | null;
	landingToSignup: number | null;
	signupToPayment: number | null;
	/** Da primeira à última ação na landing, de quem não concluiu o cadastro. */
	landingStay: number | null;
}

/** Medianas entre a PRIMEIRA vez de cada pessoa em cada etapa do período. */
async function funnelTimes(tx: ReaderTx, f: Filters, start: Date, end: Date): Promise<FunnelTimes> {
	const median = (a: string, b: string, extra = sql`true`) => {
		const [x, y] = [sql.identifier(a), sql.identifier(b)];
		const pair = sql`${y} >= ${x} and ${extra}`;
		return sql`case when count(*) filter (where ${pair}) >= 2 then percentile_cont(0.5) within group
      (order by extract(epoch from ${y} - ${x})) filter (where ${pair}) end`;
	};
	const [r] = await rows<Record<string, unknown>>(
		tx,
		sql`
      with f as (
        select l.trck_user_id,
          min(l.created_at) filter (where ${STEP_SQL.play}) as play,
          min(l.created_at) filter (where ${STEP_SQL.click}) as click,
          min(l.created_at) filter (where ${STEP_SQL.landing}) as landing,
          min(l.created_at) filter (where ${STEP_SQL.formStart}) as form_start,
          min(l.created_at) filter (where ${STEP_SQL.signup}) as signup,
          min(l.created_at) filter (where ${STEP_SQL.payment}) as payment,
          min(l.created_at) filter (where l.event_name not in ${SERVER_EVENTS} and not ${ON_VSL}) as l_first,
          max(l.created_at) filter (where l.event_name not in ${SERVER_EVENTS} and not ${ON_VSL}) as l_last
        from events_log l
        where l.created_at >= ${start} and l.created_at < ${end} and ${f.ev}
        group by l.trck_user_id
      )
      select
        ${median("play", "click")} as play_click,
        ${median("landing", "form_start")} as landing_form,
        ${median("landing", "signup")} as landing_signup,
        ${median("signup", "payment")} as signup_payment,
        ${median("l_first", "l_last", sql`signup is null`)} as landing_stay
      from f`,
	);
	const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
	return {
		landingStay: n(r?.landing_stay),
		landingToFormStart: n(r?.landing_form),
		landingToSignup: n(r?.landing_signup),
		playToClick: n(r?.play_click),
		signupToPayment: n(r?.signup_payment),
	};
}

export interface UtmRef {
	utmCampaign: string | null;
	utmTerm: string | null;
	utmContent: string | null;
}

/** Pessoa × UTMs dos eventos dela, com as etapas da tabela "Por campanha"; e as UTMs das vendas novas. */
async function campaignPeople(
	tx: ReaderTx,
	f: Filters,
	start: Date,
	end: Date,
): Promise<{ people: PersonUtmRow[]; sales: UtmRef[] }> {
	const list = await rows<Record<string, unknown>>(
		tx,
		sql`
      select l.trck_user_id as person, l.utm_campaign, l.utm_term, l.utm_content,
        bool_or(${STEP_SQL.vsl}) as vsl, bool_or(${STEP_SQL.play}) as play, bool_or(${STEP_SQL.click}) as click,
        bool_or(${STEP_SQL.landing}) as landing, bool_or(${STEP_SQL.signup}) as signup
      from events_log l
      where l.event_name in ${STEP_EVENTS} and l.created_at >= ${start} and l.created_at < ${end} and ${f.ev}
      group by 1, 2, 3, 4`,
	);
	const sales = await rows<Record<string, unknown>>(
		tx,
		sql`select p.utm_campaign, p.utm_term, p.utm_content from purchases p where ${sale(start, end)} and ${f.pu}`,
	);
	const s = (v: unknown) => (v === null || v === undefined ? null : String(v));
	const utm = (r: Record<string, unknown>): UtmRef => ({
		utmCampaign: s(r.utm_campaign),
		utmContent: s(r.utm_content),
		utmTerm: s(r.utm_term),
	});
	return {
		people: list.map(r => ({
			...utm(r),
			person: String(r.person),
			steps: {
				click: r.click === true,
				landing: r.landing === true,
				play: r.play === true,
				signup: r.signup === true,
				vsl: r.vsl === true,
			},
		})),
		sales: sales.map(utm),
	};
}

/** Página da VSL e da landing com mais pessoas no período (etiqueta dos blocos da jornada). */
async function topPages(
	tx: ReaderTx,
	f: Filters,
	start: Date,
	end: Date,
): Promise<{ vsl: string | null; landing: string | null }> {
	const list = await rows<{ page: string; vsl: boolean }>(
		tx,
		sql`
      select distinct on (vsl) page, vsl from (
        select ${pageKeySql(sql`l.event_source_url`)} as page, ${ON_VSL} as vsl, count(distinct l.trck_user_id) as people
        from events_log l
        where l.event_name = 'PageView' and l.event_source_url is not null
          and l.created_at >= ${start} and l.created_at < ${end} and ${f.ev}
        group by 1, 2
      ) x order by vsl, people desc, page`,
	);
	return {
		landing: list.find(r => !r.vsl)?.page ?? null,
		vsl: list.find(r => r.vsl)?.page ?? null,
	};
}

export interface FunnelView {
	period: Period;
	timeZone: string;
	currency: string;
	adAccounts: AdAccountsView;
	affiliates: AffiliateOption[];
	affiliateFilter: string | null;
	testExcluded: TestExcluded;
	counts: StepCounts;
	/** Contagens do período anterior (cards do topo); null em "Máximo". */
	prevCounts: StepCounts | null;
	times: FunnelTimes;
	campaign: { people: PersonUtmRow[]; sales: UtmRef[] };
	pages: { vsl: string | null; landing: string | null };
}

/** Tudo o que a aba Funil lê do banco, numa transação de leitura (o gasto da Meta vem à parte). */
export function getFunnel(sp: SearchParams): Promise<FunnelView> {
	return withDashboard(sp, async ({ tx, tz, period, currency }) => {
		const acc = await adAccounts(tx, sp);
		const f = filtersOf(sp, acc);
		const { start: s, end: e } = period;
		return {
			adAccounts: adAccountsView(acc),
			affiliateFilter: affiliateParam(sp),
			affiliates: await affiliateOptions(tx, sp),
			campaign: await campaignPeople(tx, f, s, e),
			counts: await funnelCounts(tx, sp, acc, s, e),
			currency,
			pages: await topPages(tx, f, s, e),
			period,
			prevCounts: period.compare
				? await funnelCounts(tx, sp, acc, period.prevStart, period.prevEnd)
				: null,
			testExcluded: await testExcluded(tx, period),
			times: await funnelTimes(tx, f, s, e),
			timeZone: tz,
		};
	});
}
