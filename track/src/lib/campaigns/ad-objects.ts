import type { InsightRow } from "./build";
import type { AdStructure } from "./structure";

/*
 * IDs da Meta (campanha, conjunto, anúncio) que uma consulta trouxe, para a tabela meta_ad_objects
 * (de qual conta é cada ID). Funções PURAS (testadas); quem grava é campaigns/cache.ts.
 */

export interface AdObject {
	objectId: string;
	level: "campaign" | "adset" | "ad";
}

/** Mesmo formato do ID nas UTMs (parseUtmId): só dígitos, de 6 a 25. */
const ID = /^\d{6,25}$/;

/** Sem repetição (a Insights traz o mesmo anúncio uma vez por dia) e só IDs válidos. */
function unique(list: AdObject[]): AdObject[] {
	const seen = new Map<string, AdObject>();
	for (const o of list) if (ID.test(o.objectId) && !seen.has(o.objectId)) seen.set(o.objectId, o);
	return [...seen.values()];
}

export function objectsOfRows(rows: Pick<InsightRow, "campaignId" | "adsetId" | "adId">[]): AdObject[] {
	return unique(
		rows.flatMap((r): AdObject[] => [
			{ level: "campaign", objectId: r.campaignId },
			{ level: "adset", objectId: r.adsetId },
			{ level: "ad", objectId: r.adId },
		]),
	);
}

export function objectsOfStructure(s: Pick<AdStructure, "campaigns" | "adsets" | "ads">): AdObject[] {
	const of = (level: AdObject["level"], items: object): AdObject[] =>
		Object.keys(items).map(objectId => ({ level, objectId }));
	return unique([...of("campaign", s.campaigns), ...of("adset", s.adsets), ...of("ad", s.ads)]);
}
