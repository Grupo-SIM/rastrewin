import { type PrivacyMode, toPrivacyMode } from "./mode";

/*
 * Estado público da política de privacidade (plano 0012), lido pela página rastrewin.com/privacidade:
 * o modo ligado, a versão do texto, desde quando ela vale e as versões anteriores. Sem dado pessoal
 * (nem quem trocou).
 */

export interface PolicyVersion {
	mode: PrivacyMode;
	version: string;
	/** Quando esta versão entrou em vigor (ISO). */
	since: string;
}

export interface PolicyState {
	mode: PrivacyMode;
	version: string;
	/** Desde quando a versão atual vale (ISO); null se ela não estiver no histórico. */
	since: string | null;
	/** Todas as versões, a atual primeiro. */
	history: PolicyVersion[];
}

export function policyState(
	current: { mode: string | null | undefined; version: string | null | undefined } | undefined,
	changes: readonly { mode: string; version: string; changedAt: Date }[],
): PolicyState {
	const history = [...changes]
		.sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime())
		.map(c => ({ mode: toPrivacyMode(c.mode), since: c.changedAt.toISOString(), version: c.version }));
	const version = current?.version ?? "1";
	return {
		history,
		mode: toPrivacyMode(current?.mode),
		since: history.find(h => h.version === version)?.since ?? null,
		version,
	};
}
