import { cookieDomain, persistentCookies } from "@/lib/persist-cookies";

/** POST /rw/cookies?keep=consent,id,id-li,aff — reemite os cookies do t.js com o prazo inteiro (ver persist-cookies.ts). */
export function POST(request: Request) {
	const headers = new Headers({ "Cache-Control": "no-store" });
	const origin = request.headers.get("origin");
	const domain = cookieDomain(origin);
	// Só o próprio site: pedido de outro (mesmo de um subdomínio nosso) não mexe nos cookies.
	const site = request.headers.get("sec-fetch-site");
	if (domain && (site === null || site === "same-origin")) {
		const keep = (new URL(request.url).searchParams.get("keep") ?? "").split(",");
		for (const cookie of persistentCookies(request.headers.get("cookie") ?? "", keep, domain))
			headers.append("Set-Cookie", cookie);
	}
	return new Response(null, { headers, status: 204 });
}
