"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { settings } from "@/db/schema";
import { refreshNow } from "@/lib/campaigns/cache";
import { listAdAccounts, metaRange } from "@/lib/campaigns/query";
import { readAsUser, requireSession } from "@/lib/dal";
import { resolvePeriod } from "@/lib/dashboard/period";
import { DEFAULT_TIMEZONE } from "@/lib/time";

const input = z.object({
	ate: z.string().max(10).nullish(),
	// Pode chegar de outra aba com um valor que Campanhas não usa ("~sem", conta desligada): vira "todas".
	conta: z.string().max(100).nullish(),
	de: z.string().max(10).nullish(),
	periodo: z.string().max(10).nullish(),
});

/** "Atualizar agora": busca na Meta respeitando o cooldown de 15 min por conta. */
export async function refreshCampaigns(raw: unknown): Promise<{ ok: boolean; message: string }> {
	await requireSession();
	const params = input.parse(raw);
	const tz = await readAsUser(async tx => {
		const [row] = await tx
			.select({ timezone: settings.timezone })
			.from(settings)
			.where(eq(settings.id, 1));
		return row?.timezone ?? DEFAULT_TIMEZONE;
	});
	const period = resolvePeriod(params, tz);
	const all = await listAdAccounts();
	const chosen = all.filter(a => a.adAccountId === params.conta);
	const accounts = chosen.length ? chosen : all;
	if (!accounts.length) return { message: "Nenhuma conta de anúncio ligada no painel.", ok: false };

	const meta = metaRange(period);
	const notices = await Promise.all(
		accounts.map(a => refreshNow(a, meta.since, period.to, meta.days, meta.max)),
	);
	refresh();
	const errors = notices.map((n, i) => (n ? `${accounts[i].label}: ${n}` : null)).filter(Boolean);
	return errors.length
		? { message: errors.join(" "), ok: false }
		: { message: "Dados atualizados com a Meta.", ok: true };
}
