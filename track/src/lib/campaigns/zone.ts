import { addDays, localDate, startOfLocalDay } from "@/lib/dashboard/period";
import { TIMEZONE_OPTIONS } from "@/lib/time";

/*
 * Conta de anúncios em fuso diferente do painel: a Meta soma o gasto pelos dias DA CONTA, e as vendas
 * entram pelos dias do painel. Função PURA (testada): diz a que horas do painel o dia da conta fecha.
 */

export interface ZoneNote {
	label: string;
	/** "CA #002 fecha o dia às 23:00 do painel" */
	short: string;
	/** Frase inteira, com o fuso e o efeito no gasto. */
	full: string;
}

export interface AccountZone {
	label: string;
	timeZone: string | null;
}

const zoneName = (tz: string) =>
	TIMEZONE_OPTIONS.find(o => o.value === tz)?.label.replace(/ \(.*$/, "") ?? tz;

export function zoneNotes(accounts: AccountZone[], panelZone: string, now: Date = new Date()): ZoneNote[] {
	const tomorrow = addDays(localDate(now, panelZone), 1);
	const panelEnd = startOfLocalDay(tomorrow, panelZone);
	return accounts.flatMap(({ label, timeZone }) => {
		if (!timeZone) return [];
		let end: Date;
		try {
			end = startOfLocalDay(tomorrow, timeZone);
		} catch {
			return []; // fuso que este servidor não conhece
		}
		const hours = (panelEnd.getTime() - end.getTime()) / 3_600_000;
		if (hours === 0) return [];
		const at = new Intl.DateTimeFormat("pt-BR", {
			hour: "2-digit",
			hourCycle: "h23",
			minute: "2-digit",
			timeZone: panelZone,
		}).format(end);
		const n = Math.abs(hours);
		const span =
			n === 1
				? hours > 0
					? "da última hora"
					: "da primeira hora"
				: `${hours > 0 ? "das últimas" : "das primeiras"} ${n.toLocaleString("pt-BR")} horas`;
		const short = `${label} fecha o dia às ${at} do painel`;
		return [
			{
				full: `${short} (fuso ${zoneName(timeZone)}): o gasto ${span} entra no dia ${hours > 0 ? "seguinte" : "anterior"}.`,
				label,
				short,
			},
		];
	});
}
