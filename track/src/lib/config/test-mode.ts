/*
 * Links do modo teste (card em Configurações › Geral). O t.js liga com ?rw_teste=1 e desliga com
 * ?rw_teste=0 em qualquer página rastreada; o cookie vale no domínio raiz, então um link basta por aparelho.
 */

/** Parâmetro de URL que o t.js lê (src/tracker/trck.ts). */
export const TEST_MODE_PARAM = "rw_teste";

/** Um link de ligar por site autorizado; o de desligar usa o primeiro site. Origem inválida é ignorada. */
export function testModeLinks(origins: string[]): { on: string[]; off: string | null } {
	const on: string[] = [];
	for (const origin of origins) {
		try {
			const url = new URL("/", origin);
			url.searchParams.set(TEST_MODE_PARAM, "1");
			if (!on.includes(url.toString())) on.push(url.toString());
		} catch {
			/* origem inválida: fica de fora */
		}
	}
	if (!on.length) return { off: null, on };
	const off = new URL(on[0]);
	off.searchParams.set(TEST_MODE_PARAM, "0");
	return { off: off.toString(), on };
}
