/*
 * Prazo dos cookies do t.js no Safari (iPhone). Cookie criado por script dura até 7 dias lá (24 h em alguns
 * cliques de anúncio); o mesmo cookie mandado pelo servidor do PRÓPRIO site dura o prazo inteiro. A rota
 * /rw/cookies só REEMITE o que o navegador já tem, com o mesmo valor e o prazo da política: não recebe valor
 * nenhum, então não serve para gravar outro. O subdomínio do track não serviria: ele aponta (CNAME) para
 * outro domínio, e o Safari aplica os mesmos 7 dias.
 * Igual em frontend/lib e vsl/src/lib (os dois sites têm a rota); os prazos são os do t.js.
 */

const DAY_SECONDS = 86_400;
const CONSENT_DAYS = 365;
const VISITOR_DAYS = 400;
const AFFILIATE_DAYS = 30;

const ID = /^[A-Za-z0-9_-]{8,64}$/;
const AFFILIATE = /^[A-Za-z0-9_-]{3,40}$/;

function readCookie(header: string, name: string): string | null {
	const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
	if (!match) return null;
	try {
		return decodeURIComponent(match[1] ?? "");
	} catch {
		return null;
	}
}

function readConsent(header: string): { id: string; m: boolean; v: string } | null {
	try {
		const c = JSON.parse(readCookie(header, "_trck_consent") ?? "null") as Record<string, unknown> | null;
		const { id, m, v } = c ?? {};
		if (typeof id !== "string" || !ID.test(id) || typeof m !== "boolean") return null;
		return typeof v === "string" && v.length > 0 && v.length <= 20 ? { id, m, v } : null;
	} catch {
		return null;
	}
}

/** Domínio dos cookies: o raiz, só para os sites de produção (https). Outro endereço = nada é reemitido. */
export function cookieDomain(origin: string | null): string | null {
	return origin && /^https:\/\/(?:[a-z0-9-]+\.)*rastrewin\.com$/.test(origin) ? "rastrewin.com" : null;
}

/**
 * Os Set-Cookie da resposta. `keep`: "consent" (escolha do banner), "id" (visitante com aceite), "id-li"
 * (visitante no modo sem aviso, de legítimo interesse, que não tem cookie de aceite) e "aff" (afiliado).
 * LGPD: o visitante só é reemitido com o aceite no cookie da escolha ou, com "id-li", sem recusa nele; a
 * recusa o apaga. Pedir "id-li" à toa só estica o cookie que o próprio navegador já tem.
 */
export function persistentCookies(cookieHeader: string, keep: readonly string[], domain: string): string[] {
	const out: string[] = [];
	const emit = (name: string, value: string, days: number) =>
		out.push(
			`${name}=${encodeURIComponent(value)}; Path=/; Domain=${domain}; Max-Age=${days * DAY_SECONDS}; Secure; SameSite=Lax`,
		);
	const consent = readConsent(cookieHeader);
	if (keep.includes("consent") && consent) {
		emit("_trck_consent", JSON.stringify(consent), CONSENT_DAYS);
		if (!consent.m && readCookie(cookieHeader, "_trck") !== null) emit("_trck", "", 0);
	}
	const visitor = readCookie(cookieHeader, "_trck");
	const allowed = (keep.includes("id") && consent?.m) || (keep.includes("id-li") && consent?.m !== false);
	if (allowed && visitor && ID.test(visitor)) emit("_trck", visitor, VISITOR_DAYS);
	// Só na chegada com ?aff= (o t.js pede): reemitir em toda página passaria dos 30 dias do último clique.
	const affiliate = readCookie(cookieHeader, "_trck_aff");
	if (keep.includes("aff") && affiliate && AFFILIATE.test(affiliate))
		emit("_trck_aff", affiliate, AFFILIATE_DAYS);
	return out;
}
