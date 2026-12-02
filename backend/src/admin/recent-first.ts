/**
 * Ordem da lista de clientes do admin: a data mostrada na linha ("Pago em" para quem pagou, "Cadastrado em"
 * para quem não pagou), da mais recente para a mais antiga. Empate pelo id, para a ordem não mudar entre
 * recargas e o "carregar mais" não repetir nem pular ninguém.
 */
export function recentFirst<T extends { id: string; paidAt: Date | null; createdAt: Date }>(rows: T[]): T[] {
	const at = (r: T) => (r.paidAt ?? r.createdAt).getTime();
	return [...rows].sort((a, b) => at(b) - at(a) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}
