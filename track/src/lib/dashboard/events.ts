import "server-only";
import { sql } from "drizzle-orm";
import { type Origin, originOf } from "@/lib/tracking/referrer";
import {
	ACTIVE_SALE,
	adAccounts,
	type AdAccountsView,
	adAccountsView,
	affiliateFilter,
	type AffiliateOption,
	affiliateOptions,
	notTest,
	num,
	ownHosts,
	pageParam,
	param,
	rows,
	type SearchParams,
	withDashboard,
} from "./context";
import { parseEventTypes } from "./event-types";
import type { Period } from "./period";
import { NOT_SENT_STATUSES, PURCHASE_META_STATUS } from "./revenue";

export const DELIVERY_FILTERS = [
	{ key: "todos", label: "Todos os envios" },
	{ key: "ok", label: "Meta: ok" },
	{ key: "erro", label: "Meta: com erro" },
	{ key: "pendente", label: "Meta: sem envio" },
	{ key: "expirado", label: "Payload expirado" },
	{ key: "teste", label: "Visitantes de teste" },
] as const;

/** Status do envio à Meta de cada evento (derivado do log). */
export const META_STATUS = sql`
  case
    when l.payload_meta is null and l.response_meta is null and l.created_at < now() - interval '14 days' then 'expirado'
    when l.response_meta is null then 'pendente'
    when l.response_meta ? 'test' then 'teste'
    when l.response_meta ? 'skipped' then 'pendente'
    when l.response_meta ? 'error' then 'erro'
    when exists (select 1 from jsonb_each(l.response_meta) r where coalesce((r.value->>'ok')::boolean, false) = false) then 'erro'
    else 'ok'
  end`;

export interface EventRow {
	/** "purchase" = venda (tabela purchases), mostrada como Purchase; o detalhe é o da venda. */
	kind: "event" | "purchase";
	id: number;
	createdAt: string;
	eventName: string;
	eventId: string;
	/** null = venda sem visitante ligado. */
	trckUserId: string | null;
	value: number | null;
	currency: string | null;
	utmSource: string | null;
	utmCampaign: string | null;
	/** UTM do evento; sem UTM, o site de onde a pessoa veio (1ª origem externa); senão, Direto. */
	origin: Origin;
	place: string | null;
	metaStatus: "ok" | "erro" | "pendente" | "expirado" | "teste" | (typeof NOT_SENT_STATUSES)[number];
	/** Visitante de teste (modo teste ou marcado na jornada): etiqueta TESTE. */
	isTest: boolean;
}

export interface EventsPage {
	adAccounts: AdAccountsView;
	affiliates: AffiliateOption[];
	period: Period;
	timeZone: string;
	rows: EventRow[];
	total: number;
	page: number;
	pageSize: number;
	eventNames: string[];
	/** testes = mostrar os eventos de visitante de teste (chave "Mostrar testes"; padrão: sim). */
	filters: { tipos: string[]; envio: string; q: string; testes: boolean };
}

const PAGE_SIZE = 50;

/** Nome com que as vendas aparecem na aba (o mesmo da Visão geral). */
export const PURCHASE_EVENT = "Purchase";

export function getEvents(sp: SearchParams): Promise<EventsPage> {
	return withDashboard(sp, async ({ tx, tz, period }) => {
		const { start: s, end: e } = period;
		const tipos = parseEventTypes(param(sp, "tipo"));
		const envio = DELIVERY_FILTERS.some(f => f.key === param(sp, "envio"))
			? param(sp, "envio")!
			: "todos";
		const q = (param(sp, "q") ?? "").trim().slice(0, 100);
		const page = pageParam(sp);
		// Modo teste: Eventos mostra os testes (com o selo); "Mostrar testes" desligada os esconde.
		const testes = param(sp, "testes") !== "ocultar";

		const acc = await adAccounts(tx, sp);

		const where = sql.join(
			[
				acc.filter("l"),
				affiliateFilter(sp, "l.affiliate_code"),
				sql`l.created_at >= ${s} and l.created_at < ${e}`,
				...(testes ? [] : [notTest("l.trck_user_id")]),
				...(tipos.length
					? [
							sql`l.event_name in (${sql.join(
								tipos.map(t => sql`${t}`),
								sql`, `,
							)})`,
						]
					: []),
				...(q
					? [
							sql`(l.trck_user_id = ${q} or l.event_id = ${q} or l.utm_campaign ilike ${`%${q}%`} or l.utm_source ilike ${`%${q}%`}
                or exists (select 1 from visitors v where v.trck_user_id = l.trck_user_id and v.referrer ilike ${`%${q}%`}))`,
						]
					: []),
			],
			sql` and `,
		);
		// Vendas como Purchase: as mesmas que a Visão geral conta (aprovadas, sem renovação), pela data da
		// venda. Com o filtro de tipos, só entram se Purchase estiver marcado.
		const showPurchases = !tipos.length || tipos.includes(PURCHASE_EVENT);
		const purchaseWhere = sql.join(
			[
				sql`p.status in ${ACTIVE_SALE} and not p.is_renewal`,
				acc.filter("p"),
				affiliateFilter(sp, "p.affiliate_code"),
				sql`coalesce(p.occurred_at, p.created_at) >= ${s} and coalesce(p.occurred_at, p.created_at) < ${e}`,
				...(testes ? [] : [notTest("p.trck_user_id")]),
				...(showPurchases ? [] : [sql`false`]),
				...(q
					? [
							sql`(p.trck_user_id = ${q} or p.transaction_id = ${q} or p.utm_campaign ilike ${`%${q}%`} or p.utm_source ilike ${`%${q}%`}
                or exists (select 1 from visitors v where v.trck_user_id = p.trck_user_id and v.referrer ilike ${`%${q}%`}))`,
						]
					: []),
			],
			sql` and `,
		);
		// Eventos do site + vendas, com as mesmas colunas. Local da venda = o do último evento do visitante até ela.
		const combined = sql`
        select 'event' as kind, l.id, l.created_at, l.event_name, l.event_id, l.trck_user_id, l.value, l.currency, l.utm_source, l.utm_campaign,
               nullif(concat_ws(', ', l.geo_city, l.geo_region, l.geo_country), '') as place,
               ${META_STATUS} as meta_status,
               not ${notTest("l.trck_user_id")} as is_test
        from events_log l where ${where}
        union all
        select 'purchase' as kind, p.id, coalesce(p.occurred_at, p.created_at) as created_at, ${PURCHASE_EVENT}::text as event_name,
               p.transaction_id as event_id, p.trck_user_id, p.value, p.currency, p.utm_source, p.utm_campaign,
               (select nullif(concat_ws(', ', le.geo_city, le.geo_region, le.geo_country), '') from events_log le
                 where le.trck_user_id = p.trck_user_id and le.created_at <= coalesce(p.occurred_at, p.created_at)
                 order by le.created_at desc limit 1) as place,
               ${PURCHASE_META_STATUS} as meta_status,
               not ${notTest("p.trck_user_id")} as is_test
        from purchases p where ${purchaseWhere}`;
		// "Visitantes de teste" é pelo visitante: pega também quem foi marcado depois (o evento dele foi à
		// Meta) e os eventos cujo registro de envio já foi limpo.
		// Venda não enviada por LGPD (recusou, sem visitante, sem consentimento): conta como "Meta: sem envio".
		const statusFilter =
			envio === "todos"
				? sql`true`
				: envio === "teste"
					? sql`(is_test or meta_status = 'teste')`
					: envio === "pendente"
						? sql`meta_status in ('pendente', ${sql.join(
								NOT_SENT_STATUSES.map(s => sql`${s}`),
								sql`, `,
							)})`
						: sql`meta_status = ${envio}`;

		const [{ total }] = await rows<{ total: unknown }>(
			tx,
			sql`
      select count(*) as total from (${combined}) x where ${statusFilter}`,
		);
		const list = await rows<Record<string, unknown>>(
			tx,
			sql`
      select x.*, (select v.referrer from visitors v where v.trck_user_id = x.trck_user_id) as referrer
      from (
        select * from (${combined}) c where ${statusFilter}
        order by created_at desc, kind, id desc
        limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}
      ) x
      order by x.created_at desc, x.kind, x.id desc`,
		);
		const names = await rows<{ event_name: string }>(
			tx,
			sql`
      select distinct event_name from events_log where created_at >= ${s} and created_at < ${e}
      union
      select ${PURCHASE_EVENT}::text where exists (
        select 1 from purchases p where p.status in ${ACTIVE_SALE} and not p.is_renewal
          and coalesce(p.occurred_at, p.created_at) >= ${s} and coalesce(p.occurred_at, p.created_at) < ${e})
      order by 1`,
		);

		const own = await ownHosts(tx);

		return {
			adAccounts: adAccountsView(acc),
			affiliates: await affiliateOptions(tx, sp),
			eventNames: names.map(n => n.event_name),
			filters: { envio, q, testes, tipos },
			page,
			pageSize: PAGE_SIZE,
			period,
			rows: list.map(x => ({
				createdAt: new Date(x.created_at as string).toISOString(),
				currency: (x.currency as string) ?? null,
				eventId: String(x.event_id),
				eventName: String(x.event_name),
				id: num(x.id),
				isTest: x.is_test === true,
				kind: x.kind === "purchase" ? "purchase" : "event",
				metaStatus: x.meta_status as EventRow["metaStatus"],
				origin: originOf(
					{
						referrer: (x.referrer as string) ?? null,
						utmCampaign: (x.utm_campaign as string) ?? null,
						utmSource: (x.utm_source as string) ?? null,
					},
					own,
				),
				place: (x.place as string) ?? null,
				trckUserId: x.trck_user_id === null ? null : String(x.trck_user_id),
				utmCampaign: (x.utm_campaign as string) ?? null,
				utmSource: (x.utm_source as string) ?? null,
				value: x.value === null ? null : num(x.value),
			})),
			timeZone: tz,
			total: num(total),
		};
	});
}
