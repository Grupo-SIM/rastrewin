import { type SQL, sql } from "drizzle-orm";

/**
 * A venda (coluna `trck_user_id` qualificada, literal do código) é de visitante que HOJE recusa marketing.
 * A venda guarda o aceite do momento da compra (`marketing_consent`); quem revogou depois não pode ter um
 * envio ainda pendente mandado à Meta ou ao GA4 (LGPD). Venda sem visitante não entra aqui.
 */
export function revokedSale(column: string): SQL {
	if (!/^[a-z_]+\.trck_user_id$/.test(column))
		throw new Error(`revokedSale: coluna não qualificada (${column})`);
	return sql`exists (select 1 from visitors rv where rv.consent_marketing is false and rv.trck_user_id = ${sql.raw(column)})`;
}
