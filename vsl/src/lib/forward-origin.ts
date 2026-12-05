/*
 * Origem do anúncio no link do botão (VSL → rastrewin.com).
 * A VSL não grava nada: só repassa, na URL do botão, as UTMs, o fbclid e o código do afiliado (`aff`)
 * com que a pessoa chegou.
 * O t.js da landing lê a URL só DEPOIS do aceite no banner (antes, não grava nem envia nada),
 * então quem não respondeu o banner na VSL e aceita na landing não perde a origem.
 * O `aff` na URL da landing faz os eventos dela (Pixel e CAPI) levarem o afiliado na URL, que é o que
 * os públicos por afiliado na Meta usam ("URL contém aff=CODIGO"). Vem só da URL da VSL, nunca do
 * cookie `_trck_aff`, para não passar o código de um clique antigo como se fosse deste.
 * LGPD: quem recusou o banner (cookie necessário _trck_consent com m: false) não leva a origem adiante.
 */

/** UTMs, o clique da Meta e o afiliado. Nenhum outro parâmetro da URL é repassado. */
export const ORIGIN_KEYS = [
	"utm_source",
	"utm_medium",
	"utm_campaign",
	"utm_term",
	"utm_content",
	"fbclid",
	"aff",
] as const;

/** Mesmo formato que o t.js e o track aceitam para o código do afiliado; outro valor não vai. */
const AFF_RE = /^[A-Za-z0-9_-]{3,40}$/;

/** Mesmo limite que o t.js aplica às UTMs guardadas. */
const MAX_VALUE = 300;
/**
 * O fbclid vai inteiro ou não vai: cortado, a landing trocaria o `_fbc` certo por um que a Meta não reconhece.
 * Limite do que o track aceita (fbc de até 500, com o prefixo `fb.1.<hora>.`).
 */
const MAX_FBCLID = 480;

/**
 * Parâmetros de origem presentes na query da VSL (só os de ORIGIN_KEYS, não vazios; UTMs cortadas em
 * 300 caracteres; `aff` só no formato válido, nunca cortado).
 */
export function originParams(search: string): [string, string][] {
	const query = new URLSearchParams(search);
	const out: [string, string][] = [];
	for (const key of ORIGIN_KEYS) {
		const value = query.get(key)?.trim();
		if (!value || (key === "fbclid" && value.length > MAX_FBCLID)) continue;
		if (key === "aff" && !AFF_RE.test(value)) continue;
		out.push([key, key === "fbclid" || key === "aff" ? value : value.slice(0, MAX_VALUE)]);
	}
	return out;
}

/**
 * A pessoa recusou o banner? Lê o cookie necessário _trck_consent ({ id, v, m }) que o t.js grava em
 * .rastrewin.com. Recusa em qualquer versão do texto conta (regra conservadora). Sem cookie ou cookie
 * inválido = não respondeu.
 */
export function refusedConsent(cookieString: string): boolean {
	const match = cookieString.match(/(?:^|;\s*)_trck_consent=([^;]*)/);
	if (!match) return false;
	try {
		const consent = JSON.parse(decodeURIComponent(match[1] ?? "")) as { m?: unknown } | null;
		return consent?.m === false;
	} catch {
		return false;
	}
}

/** Link do botão: o destino com a origem do anúncio, sem sobrescrever o que ele já tiver. Recusa = destino puro. */
export function ctaHref(destination: string, search: string, cookieString: string): string {
	if (refusedConsent(cookieString)) return destination;
	const params = originParams(search);
	if (!params.length) return destination;
	try {
		const url = new URL(destination);
		for (const [key, value] of params) if (!url.searchParams.has(key)) url.searchParams.set(key, value);
		return url.toString();
	} catch {
		return destination;
	}
}
