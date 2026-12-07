import { TRACK_URL } from "@/lib/track";

/*
 * Qual política mostrar em /privacidade (plano 0012). O modo é trocado por um botão no painel do track, e a
 * página lê o estado público em GET /api/privacy/policy (sem dado pessoal), revalidado a cada 60 s.
 * Se a consulta falhar (track fora do ar), a página mostra a política do modo com aviso (decisão D1): o t.js
 * também vem do track, então, com ele fora, nada é rastreado e o texto do modo com aviso continua verdadeiro.
 */

export type PolicyMode = "consent" | "legitimate_interest";

export interface PolicyVersion {
	mode: PolicyMode;
	version: string;
	/** Quando a versão entrou em vigor (ISO). */
	since: string;
}

export interface PolicyState {
	mode: PolicyMode;
	version: string;
	since: string | null;
	/** Todas as versões, a atual primeiro. */
	history: PolicyVersion[];
}

/** Data em que o advogado aprovou o texto de cada modo: nenhuma versão vale antes do seu texto. */
export const TEXT_APPROVED_AT: Record<PolicyMode, string> = {
	consent: "2026-11-20T12:00:00-03:00",
	legitimate_interest: "2026-12-07T12:00:00-03:00",
};

export const REVALIDATE_SECONDS = 60;

const isMode = (v: unknown): v is PolicyMode => v === "consent" || v === "legitimate_interest";
const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

function parse(body: unknown): PolicyState | null {
	if (!body || typeof body !== "object") return null;
	const b = body as Record<string, unknown>;
	if (!isMode(b.mode) || typeof b.version !== "string" || !Array.isArray(b.history)) return null;
	const history = b.history.filter(
		(h): h is PolicyVersion =>
			!!h && typeof h === "object" && isMode(h.mode) && typeof h.version === "string" && isIso(h.since),
	);
	return { history, mode: b.mode, since: isIso(b.since) ? b.since : null, version: b.version };
}

/** Estado da política no track; null se não der para saber (a página cai no modo com aviso). */
export async function getPolicyState(): Promise<PolicyState | null> {
	if (!TRACK_URL) return null;
	try {
		const res = await fetch(`${TRACK_URL}/api/privacy/policy`, {
			next: { revalidate: REVALIDATE_SECONDS },
			signal: AbortSignal.timeout(3000),
		});
		if (!res.ok) return null;
		return parse(await res.json());
	} catch {
		return null;
	}
}

/** Início de cada versão: a data da troca, mas nunca antes da aprovação do texto daquele modo. */
export function versionStart(v: Pick<PolicyVersion, "mode" | "since">): string {
	const approved = TEXT_APPROVED_AT[v.mode];
	return Date.parse(v.since) < Date.parse(approved) ? approved : v.since;
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
	day: "numeric",
	month: "long",
	timeZone: "America/Sao_Paulo",
	year: "numeric",
});

/** "7 de dezembro de 2026", no fuso de São Paulo. */
export const formatPolicyDate = (iso: string) => dateFmt.format(new Date(iso));
