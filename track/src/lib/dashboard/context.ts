import "server-only";
import { eq, type SQL, sql } from "drizzle-orm";
import type { ReaderTx } from "@/db";
import { settings } from "@/db/schema";
import { type AccountState, STRUCTURE_KEY_SUFFIX } from "@/lib/campaigns/structure";
import { readAsUser } from "@/lib/dal";
import { DEFAULT_TIMEZONE } from "@/lib/time";
import { ownHostsOf } from "@/lib/tracking/referrer";
import { type AdAccountOption, NO_AD_ACCOUNT, selectedAdAccount, sortAdAccounts } from "./ad-account";
import { AFFILIATE_PARAM, ANY_AFFILIATE, isAffiliateGroup, NO_AFFILIATE } from "./affiliate";
import { type Period, resolvePeriod } from "./period";

export type SearchParams = Record<string, string | string[] | undefined>;
export interface DashboardCtx {
	tx: ReaderTx;
	tz: string;
	period: Period;
	currency: string;
}

export function param(sp: SearchParams, key: string): string | null {
	const v = sp[key];
	return (Array.isArray(v) ? v[0] : v) ?? null;
}

/** Página da lista (`?page=`): inteiro a partir de 1. */
export function pageParam(sp: SearchParams): number {
	return Math.max(1, Math.min(10_000, Math.trunc(Number(param(sp, "page"))) || 1));
}

/**
 * Abre UMA transação de leitura (app_reader + RLS, sessão validada) para a página,
 * lê o fuso/moeda do painel e resolve o período a partir da URL.
 */
export function withDashboard<T>(sp: SearchParams, fn: (ctx: DashboardCtx) => Promise<T>): Promise<T> {
	return readAsUser(async tx => {
		const [row] = await tx
			.select({ currency: settings.currency, timezone: settings.timezone })
			.from(settings)
			.where(eq(settings.id, 1));
		const tz = row?.timezone ?? DEFAULT_TIMEZONE;
		const periodo = param(sp, "periodo");
		const period = resolvePeriod(
			{ ate: param(sp, "ate"), de: param(sp, "de"), periodo },
			tz,
			undefined,
			periodo === "max" ? await firstDataDay(tx, tz) : null,
		);
		return fn({ currency: row?.currency ?? "BRL", period, tx, tz });
	});
}

/** Data local (no fuso) do registro mais antigo do track: visita, evento ou venda. null sem dados. */
export async function firstDataDay(tx: ReaderTx, tz: string): Promise<string | null> {
	const [r] = await rows<{ day: string | null }>(
		tx,
		sql`select ((least(
          (select min(created_at) from visitors),
          (select min(created_at) from events_log),
          (select min(coalesce(occurred_at, created_at)) from purchases)
        ) at time zone ${tz})::date)::text as day`,
	);
	return r?.day ?? null;
}

/** Sites próprios (origens autorizadas + domínios do checkout): referrer deles não é origem. */
export async function ownHosts(tx: ReaderTx): Promise<string[]> {
	const [row] = await tx
		.select({ allowed: settings.allowedOrigins, checkout: settings.checkoutDomains })
		.from(settings)
		.where(eq(settings.id, 1));
	return ownHostsOf(row?.allowed, row?.checkout);
}

/** Executa SQL e devolve as linhas tipadas. */
export async function rows<T>(tx: ReaderTx, query: SQL): Promise<T[]> {
	const result = await tx.execute(query);
	return result.rows as T[];
}

export const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

export { notTest } from "@/lib/tracking/test-mode";

/** Visitantes de teste com atividade no período (evento ou venda): a nota "ficaram fora destes números". */
export interface TestExcluded {
	visitors: number;
	events: number;
}

export async function testExcluded(tx: ReaderTx, period: Period): Promise<TestExcluded> {
	const { start: s, end: e } = period;
	const [r] = await rows<{ visitors: unknown; events: unknown }>(
		tx,
		sql`
      with t as (select trck_user_id from visitors where is_test),
      ev as (
        select l.trck_user_id from events_log l join t using (trck_user_id)
        where l.created_at >= ${s} and l.created_at < ${e}
      ),
      pu as (
        select p.trck_user_id from purchases p join t using (trck_user_id)
        where coalesce(p.occurred_at, p.created_at) >= ${s} and coalesce(p.occurred_at, p.created_at) < ${e}
      )
      select (select count(*) from (select trck_user_id from ev union select trck_user_id from pu) x) as visitors,
             (select count(*) from ev) as events`,
	);
	return { events: num(r?.events), visitors: num(r?.visitors) };
}

/** Statuses que contam como venda (aprovada ou em mediação). */
export const ACTIVE_SALE = sql`('approved', 'refund_requested')`;
export const REFUNDED = sql`('refunded', 'chargeback')`;

/**
 * Filtro de afiliado da URL: um código, `NO_AFFILIATE`, `ANY_AFFILIATE` ou null (sem filtro: sem afiliados
 * + todos os afiliados). Valor inválido = sem filtro.
 */
export function affiliateParam(sp: SearchParams): string | null {
	const v = param(sp, "afiliado");
	return v !== null && (isAffiliateGroup(v) || AFFILIATE_PARAM.test(v)) ? v : null;
}

/**
 * ÚNICO ponto da regra do filtro "Afiliado" (`?afiliado=CODE`). Devolve a condição SQL para a coluna
 * `affiliate_code` da tabela consultada (`column`, ex.: "p.affiliate_code"); sem filtro devolve `true`.
 * Use em toda consulta que o filtro afeta (events_log, video_views e purchases têm a coluna).
 * `column` é sempre um literal do código, nunca entrada do usuário.
 */
export function affiliateFilter(sp: SearchParams, column = "affiliate_code"): SQL {
	const selected = affiliateParam(sp);
	const col = sql.raw(column);
	if (selected === null) return sql`true`;
	if (selected === NO_AFFILIATE) return sql`${col} is null`;
	if (selected === ANY_AFFILIATE) return sql`${col} is not null`;
	return sql`${col} = ${selected}`;
}

/**
 * Nome do afiliado para exibir: o da própria venda ou, sem ele (a SimIntPay nem sempre manda), o mais
 * recente que outra venda do mesmo código trouxe. `codeCol`/`nameCol` são expressões SQL literais do
 * código (coluna ou agregado), nunca entrada do usuário.
 */
export function affiliateNameSql(codeCol: string, nameCol: string): SQL {
	const code = sql.raw(codeCol);
	const name = sql.raw(nameCol);
	return sql`coalesce(${name}, (select pn.affiliate_name from purchases pn
    where pn.affiliate_code = ${code} and pn.affiliate_name is not null
    order by pn.updated_at desc limit 1))`;
}

export interface AffiliateOption {
	code: string;
	/** Nome informado pela SimIntPay (da venda mais recente), se houver. */
	name: string | null;
}

/** Códigos conhecidos (vendas e visitantes) com o nome, para o filtro. O selecionado sempre aparece. */
export async function affiliateOptions(tx: ReaderTx, sp: SearchParams): Promise<AffiliateOption[]> {
	const list = await rows<{ code: string; name: string | null }>(
		tx,
		sql`
      with codes as (
        select affiliate_code as code from purchases where affiliate_code is not null
        union
        select affiliate_code from visitors where affiliate_code is not null
      )
      select c.code,
             (select p.affiliate_name from purchases p
               where p.affiliate_code = c.code and p.affiliate_name is not null
               order by p.updated_at desc limit 1) as name
      from codes c order by lower(c.code) limit 300`,
	);
	const selected = affiliateParam(sp);
	if (selected && !isAffiliateGroup(selected) && !list.some(o => o.code === selected))
		list.push({ code: selected, name: null });
	return list;
}

/**
 * Condição "a linha é da conta": pelas UTMs, com a mesma ordem de Campanhas (ID do anúncio > conjunto >
 * campanha; o próximo nível só vale se o anterior não é de nenhuma conta cadastrada). Não usa o nome da
 * campanha, que pode se repetir entre contas. O ID é o fim da UTM ("Nome|120…" ou só o ID), como em
 * `parseUtmId` (campaigns/build.ts); o formato não precisa ser conferido, porque meta_ad_objects só tem
 * IDs válidos. `account` = NO_AD_ACCOUNT: nenhum nível é de conta cadastrada.
 *
 * As subconsultas não dependem da linha: o Postgres monta cada conjunto UMA vez por consulta. Com uma
 * busca por linha, a Visão geral levava 7 s com 200 mil eventos (assim, 0,6 s).
 * `table` é o nome ou apelido da tabela consultada (events_log, video_views e purchases têm as UTMs).
 */
function adAccountSql(table: string, account: string): SQL {
	if (!/^[a-z_]+$/.test(table)) throw new Error(`adAccountSql: tabela inválida (${table})`);
	const id = (column: string) =>
		sql`coalesce(btrim(split_part(${sql.raw(`${table}.${column}`)}, '|', -1), E' \\t\\r\\n'), '')`;
	const known = sql`(select ao.object_id from meta_ad_objects ao
    join meta_ad_accounts aa on aa.ad_account_id = ao.ad_account_id)`;
	const mine = sql`(select ao.object_id from meta_ad_objects ao
    join meta_ad_accounts aa on aa.ad_account_id = ao.ad_account_id where ao.ad_account_id = ${account})`;
	const [ad, adset, campaign] = [id("utm_content"), id("utm_term"), id("utm_campaign")];
	if (account === NO_AD_ACCOUNT)
		return sql`(${ad} not in ${known} and ${adset} not in ${known} and ${campaign} not in ${known})`;
	return sql`(${ad} in ${mine} or (${ad} not in ${known}
    and (${adset} in ${mine} or (${adset} not in ${known} and ${campaign} in ${mine}))))`;
}

/** Contas cadastradas com as duas situações (painel e Meta). Não lê token. */
export async function adAccountOptions(tx: ReaderTx): Promise<AdAccountOption[]> {
	const list = await rows<{ id: string; label: string; on: boolean; meta: string | null }>(
		tx,
		sql`
      select a.ad_account_id as id, a.label, a.active as "on",
             (select c.data ->> 'account' from meta_insights_cache c
               where a.active and c.cache_key = a.ad_account_id || ${STRUCTURE_KEY_SUFFIX}) as meta
      from meta_ad_accounts a order by a.created_at`,
	);
	const state = (v: string | null): AccountState | null =>
		v === "desativada" || v === "encerrada" ? v : null;
	return sortAdAccounts(
		list.map(a => ({ adAccountId: a.id, label: a.label, meta: state(a.meta), on: a.on })),
	);
}

export interface AdAccounts {
	options: AdAccountOption[];
	/** ID da conta, `NO_AD_ACCOUNT` ou null (todas as contas). */
	selected: string | null;
	/**
	 * ÚNICO ponto da regra do filtro "Conta de anúncios" (`?conta=`): condição SQL para a tabela (nome ou
	 * apelido) consultada; sem filtro devolve `true`. Use em toda consulta que o filtro afeta.
	 */
	filter: (table: string) => SQL;
}

/** Filtro "Conta de anúncios" da página: opções do menu, conta escolhida e a condição SQL. */
export async function adAccounts(tx: ReaderTx, sp: SearchParams): Promise<AdAccounts> {
	const options = await adAccountOptions(tx);
	const selected = selectedAdAccount(param(sp, "conta"), options);
	return {
		filter: table => (selected === null ? sql`true` : adAccountSql(table, selected)),
		options,
		selected,
	};
}

/** O que a tela precisa do filtro (sem a função, que não vai para componente cliente). */
export type AdAccountsView = Pick<AdAccounts, "options" | "selected">;
export const adAccountsView = ({ options, selected }: AdAccounts): AdAccountsView => ({ options, selected });
