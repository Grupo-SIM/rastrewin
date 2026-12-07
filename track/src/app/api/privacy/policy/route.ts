import { eq } from "drizzle-orm";
import { serviceDb } from "@/db";
import { privacyModeChanges, settings } from "@/db/schema";
import { rateLimitKey } from "@/lib/http/client-ip";
import { json } from "@/lib/http/cors";
import { createRateLimiter } from "@/lib/http/rate-limit";
import { policyState } from "@/lib/privacy/policy-state";

/*
 * GET /api/privacy/policy — estado público da política de privacidade (plano 0012): modo ligado, versão,
 * desde quando ela vale e as versões anteriores. Lido no servidor pela página rastrewin.com/privacidade,
 * que mostra o texto aprovado do modo ligado. Sem dado pessoal (nem quem trocou), por isso sem CORS nem
 * origem: qualquer um pode ler. Cache de 60 s, como o /api/config/public.
 */

const limiter = createRateLimiter({ burst: 30, perMinute: 60 });

export async function GET(request: Request) {
	if (!limiter.take(rateLimitKey(request.headers))) return json({ error: "muitas requisições" }, 429);
	const db = serviceDb();
	const [current] = await db
		.select({ mode: settings.privacyMode, version: settings.consentVersion })
		.from(settings)
		.where(eq(settings.id, 1));
	const changes = await db
		.select({
			changedAt: privacyModeChanges.changedAt,
			mode: privacyModeChanges.mode,
			version: privacyModeChanges.version,
		})
		.from(privacyModeChanges);
	return json(policyState(current, changes), 200, { "Cache-Control": "public, max-age=60" });
}
