import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { serviceDb } from "@/db";
import { consentRecords, eventsLog, visitors } from "@/db/schema";
import type { ConsentInput } from "@/lib/tracking/schemas";

/** Página sem query nem # (a query pode levar UTMs, fbclid ou dados pessoais). */
export function pagePathOf(pageUrl: string | null | undefined): string | null {
	if (!pageUrl) return null;
	try {
		return new URL(pageUrl).pathname.slice(0, 500) || "/";
	} catch {
		return null;
	}
}

/** A mesma URL sem query nem # (em SQL; nulo continua nulo). */
function withoutQuery(column: typeof visitors.landingUrl | typeof eventsLog.eventSourceUrl) {
	return sql<string | null>`regexp_replace(${column}, '[?#].*$', '')`;
}

/**
 * Grava a escolha do banner (prova do consentimento) e aplica no visitante:
 * - aceitou: consent_marketing = true (os eventos seguintes vão à Meta/GA4);
 * - recusou/revogou: consent_marketing = false e os identificadores de marketing do visitante
 *   (fbc, fbp, ids do GA) são apagados, para não serem usados em nenhum envio. As URLs gravadas
 *   (landing_url do visitante e event_source_url dos eventos dele) perdem a query e o #, que levam
 *   fbclid, gclid e UTMs; fica só domínio + caminho, o que as abas Páginas e Jornada usam.
 */
export async function recordConsent(input: ConsentInput, origin: string) {
	const db = serviceDb();
	await db.transaction(async tx => {
		await tx.insert(consentRecords).values({
			action: input.action,
			consentId: input.consent_id,
			marketing: input.marketing,
			origin,
			pagePath: pagePathOf(input.page_url),
			trckUserId: input.trck_user_id ?? null,
			version: input.version,
		});
		if (!input.trck_user_id) return;
		await tx
			.update(visitors)
			.set({
				consentAt: sql`now()`,
				consentMarketing: input.marketing,
				// Aceite pelo cartão (também no modo sem aviso, pelo rodapé): a base passa a ser o consentimento.
				...(input.marketing
					? { marketingBasis: "consent" as const }
					: {
							fbc: null,
							fbp: null,
							gaClientId: null,
							gaSessionId: null,
							landingUrl: withoutQuery(visitors.landingUrl),
						}),
				updatedAt: sql`now()`,
			})
			.where(eq(visitors.trckUserId, input.trck_user_id));
		if (input.marketing) return;
		await tx
			.update(eventsLog)
			.set({ eventSourceUrl: withoutQuery(eventsLog.eventSourceUrl) })
			.where(
				and(eq(eventsLog.trckUserId, input.trck_user_id), sql`${eventsLog.eventSourceUrl} ~ '[?#]'`),
			);
	});
}
