import "server-only";
import { sql } from "drizzle-orm";
import { serviceDb } from "@/db";
import { visitors } from "@/db/schema";
import type { Geo } from "@/lib/geo";
import type { MarketingBasis } from "@/lib/privacy/mode";
import { hashed, normEmail, normLastName, normName, normPhone } from "./normalize";

export interface VisitorInput {
	/** Código do afiliado (último clique). Só chega com o aceite de marketing. */
	affiliateCode?: string | null;
	trckUserId: string;
	/**
	 * true quando a requisição veio com o rastreio permitido: aceite do banner ou, no modo sem aviso, sem
	 * recusa (legítimo interesse). A base fica em `marketingBasis`.
	 */
	consentMarketing?: boolean;
	/** Base legal do envio (`captureBasis`). Sem o campo, mantém a anterior. */
	marketingBasis?: MarketingBasis | null;
	email?: string | null;
	phone?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	fbp?: string | null;
	fbc?: string | null;
	gaClientId?: string | null;
	gaSessionId?: string | null;
	utmSource?: string | null;
	utmMedium?: string | null;
	utmCampaign?: string | null;
	utmTerm?: string | null;
	utmContent?: string | null;
	referrer?: string | null;
	landingUrl?: string | null;
	ip?: string | null;
	userAgent?: string | null;
	geo: Geo;
	pixelId?: string | null;
	/** Modo teste do t.js: marca o visitante como teste. Sem o campo, mantém (só o painel desmarca). */
	isTest?: boolean;
}

export type VisitorRow = typeof visitors.$inferSelect;

/**
 * UPSERT do visitante. Regras:
 * - dados novos só sobrescrevem se vierem preenchidos (coalesce);
 * - UTMs: última origem com UTM (o conjunto inteiro é trocado junto);
 * - referrer: a PRIMEIRA origem externa (a rota já descarta o próprio site); landing_url: a da 1ª visita;
 * - email fica em texto (painel); telefone e nomes, só o hash;
 * - modo teste: liga e marca a data na 1ª vez; nunca desliga por aqui (só pelo painel).
 */
export async function upsertVisitor(input: VisitorInput): Promise<VisitorRow> {
	const email = normEmail(input.email);
	const hasUtm = Boolean(
		input.utmSource || input.utmMedium || input.utmCampaign || input.utmTerm || input.utmContent,
	);

	const values = {
		affiliateCode: input.affiliateCode ?? null,
		consentAt: input.consentMarketing ? sql`now()` : null,
		consentMarketing: input.consentMarketing ? true : null,
		email,
		emHash: hashed(email),
		fbc: input.fbc ?? null,
		fbp: input.fbp ?? null,
		fnHash: hashed(normName(input.firstName)),
		gaClientId: input.gaClientId ?? null,
		gaSessionId: input.gaSessionId ?? null,
		geoCity: input.geo.city,
		geoCountry: input.geo.country,
		geoRegion: input.geo.region,
		ip: input.ip ?? null,
		isTest: input.isTest === true,
		landingUrl: input.landingUrl ?? null,
		lnHash: hashed(normLastName(input.lastName)),
		marketingBasis: input.marketingBasis ?? null,
		phHash: hashed(normPhone(input.phone)),
		pixelId: input.pixelId ?? null,
		referrer: input.referrer ?? null,
		testMarkedAt: input.isTest ? sql`now()` : null,
		trckUserId: input.trckUserId,
		userAgent: input.userAgent ?? null,
		utmCampaign: hasUtm ? (input.utmCampaign ?? null) : null,
		utmContent: hasUtm ? (input.utmContent ?? null) : null,
		utmMedium: hasUtm ? (input.utmMedium ?? null) : null,
		utmSource: hasUtm ? (input.utmSource ?? null) : null,
		utmTerm: hasUtm ? (input.utmTerm ?? null) : null,
	};

	const keepOld = (col: string) => sql.raw(`coalesce(excluded.${col}, visitors.${col})`);
	const keepFirst = (col: string) => sql.raw(`coalesce(visitors.${col}, excluded.${col})`);
	const utm = (col: string) => (hasUtm ? sql.raw(`excluded.${col}`) : sql.raw(`visitors.${col}`));
	const geo = (col: string) =>
		input.geo.country ? sql.raw(`excluded.${col}`) : sql.raw(`visitors.${col}`);

	const [row] = await serviceDb()
		.insert(visitors)
		.values(values)
		.onConflictDoUpdate({
			set: {
				// Afiliado: último clique vence; sem código no envio, mantém o anterior.
				affiliateCode: keepOld("affiliate_code"),
				// Aceite: liga (e marca a data só quando muda). Sem o campo, mantém o que estava.
				consentAt: input.consentMarketing
					? sql.raw(
							"case when visitors.consent_marketing is true then visitors.consent_at else now() end",
						)
					: sql.raw("visitors.consent_at"),
				consentMarketing: input.consentMarketing
					? sql.raw("true")
					: sql.raw("visitors.consent_marketing"),
				email: keepOld("email"),
				emHash: keepOld("em_hash"),
				fbc: keepOld("fbc"),
				fbp: keepOld("fbp"),
				fnHash: keepOld("fn_hash"),
				gaClientId: keepOld("ga_client_id"),
				gaSessionId: keepOld("ga_session_id"),
				geoCity: geo("geo_city"),
				geoCountry: geo("geo_country"),
				geoRegion: geo("geo_region"),
				ip: keepOld("ip"),
				isTest: input.isTest ? sql.raw("true") : sql.raw("visitors.is_test"),
				landingUrl: keepFirst("landing_url"),
				lnHash: keepOld("ln_hash"),
				// Base legal do último envio: aceitou depois de rastreado sem aviso → passa a consentimento.
				marketingBasis: keepOld("marketing_basis"),
				phHash: keepOld("ph_hash"),
				pixelId: keepFirst("pixel_id"),
				referrer: keepFirst("referrer"),
				testMarkedAt: input.isTest
					? sql.raw("case when visitors.is_test then visitors.test_marked_at else now() end")
					: sql.raw("visitors.test_marked_at"),
				updatedAt: sql`now()`,
				userAgent: keepOld("user_agent"),
				utmCampaign: utm("utm_campaign"),
				utmContent: utm("utm_content"),
				utmMedium: utm("utm_medium"),
				utmSource: utm("utm_source"),
				utmTerm: utm("utm_term"),
			},
			target: visitors.trckUserId,
		})
		.returning();
	return row;
}
