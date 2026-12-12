export const API = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export interface Raffle {
	id: string;
	title: string;
	prize: string;
	site: string;
	siteColor: string;
	siteEmoji: string;
	seed: number;
	startsAt: string;
	endsAt: string;
	participants: number;
	participantsSimulated?: boolean;
	ended: boolean;
	winnerName: string | null;
	/** O usuário logado é o ganhador. O id do ganhador não vem da API. */
	mine: boolean;
	entered: boolean;
}

export interface User {
	id: string;
	name: string;
	email: string;
	plan: string;
	status: string;
	role: string;
	phoneVerified: boolean;
	expiresAt: string | null;
	pendingPlan?: string | null;
	checkoutUrl: string | null;
}

/** Token da sessão (JWT de 7 dias). */
export const TOKEN_KEY = "userToken";

export function clearSession() {
	try {
		localStorage.removeItem(TOKEN_KEY);
		// Chave da versão antiga, em que o userId fazia as vezes de sessão.
		localStorage.removeItem("userId");
	} catch {}
}

/** Toda chamada leva o token quando há sessão: o backend decide o que exige login. */
export async function api<T>(path: string, init?: RequestInit & { admin?: boolean }): Promise<T> {
	const headers: Record<string, string> = { "Content-Type": "application/json" };
	try {
		const token = localStorage.getItem(TOKEN_KEY);
		if (token) headers.Authorization = `Bearer ${token}`;
	} catch {}
	const res = await fetch(`${API}${path}`, {
		...init,
		headers: { ...headers, ...(init?.headers as object) },
	});
	if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
	return res.json();
}

export function fmtRemaining(ms: number) {
	if (ms <= 0) return "00:00:00";
	const s = Math.floor(ms / 1000);
	const d = Math.floor(s / 86400);
	const h = String(Math.floor((s % 86400) / 3600)).padStart(2, "0");
	const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
	const sec = String(s % 60).padStart(2, "0");
	return `${d > 0 ? `${d}d ` : ""}${h}:${m}:${sec}`;
}
