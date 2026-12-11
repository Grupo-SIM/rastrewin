import { formatInt, formatMoney, formatPct } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";

/*
 * "Jornada completa" da aba Funil: etapas em blocos, cada uma com pessoas, % da etapa anterior do mesmo
 * bloco e custo por pessoa. Barras na escala da maior etapa do track (o bloco Anúncio, da Meta, tem escala
 * própria e cor neutra). No celular a barra vai para a linha de baixo e o custo sai (fica na tabela).
 */

export interface JourneyRow {
	label: string;
	hint?: string;
	/** null = número indisponível (Meta fora, filtro de afiliado, cópia antiga do cache). */
	value: number | null;
	/** % da etapa anterior do bloco; null = primeira do bloco ou sem base. */
	fromPrev: number | null;
	cost: number | null;
	loss?: "count" | "pct" | "both";
}

export interface JourneyGroup {
	title: string;
	tag?: string | null;
	/** Cor das barras do bloco (token CSS). */
	color: string;
	rows: JourneyRow[];
	/** Escala das barras do bloco (a maior etapa). */
	max: number;
}

const LOSS_LABEL = { both: "maior perda", count: "maior perda", pct: "maior perda %" } as const;

export function JourneyFunnel({ groups, currency }: { groups: JourneyGroup[]; currency: string }) {
	return (
		<div className="flex flex-col">
			<div className="text-muted-foreground hidden grid-cols-[13rem_1fr_4.5rem_8.5rem_6rem] gap-3 border-b pb-1.5 text-[11px] tracking-wider uppercase sm:grid">
				<span>Etapa</span>
				<span />
				<span className="text-right">Pessoas</span>
				<span className="text-right">da etapa anterior</span>
				<span className="text-right">custo/pessoa</span>
			</div>
			{groups.map(g => (
				<section key={g.title} aria-label={g.title} className="mt-4 first:mt-3">
					<h4 className="text-muted-foreground after:bg-border mb-1 flex items-center gap-2 text-[11px] tracking-wider uppercase after:h-px after:flex-1">
						{g.title}
						{g.tag && (
							<span className="rounded-md border px-1.5 text-[11px] tracking-normal normal-case">
								{g.tag}
							</span>
						)}
					</h4>
					<ol>
						{g.rows.map(r => {
							const width =
								r.value === null || !g.max
									? 0
									: Math.max(r.value ? 1.2 : 0, (r.value / g.max) * 100);
							return (
								<li
									key={r.label}
									className="grid grid-cols-[1fr_3.5rem_6.5rem] items-center gap-x-3 gap-y-1 py-1.5 sm:grid-cols-[13rem_1fr_4.5rem_8.5rem_6rem]"
								>
									<span className="text-sm leading-tight">
										{r.label}
										{r.hint && (
											<span className="text-muted-foreground block text-xs">
												{r.hint}
											</span>
										)}
									</span>
									<span className="bg-muted/50 relative col-span-3 row-start-2 h-6 overflow-hidden rounded-[4px] sm:col-span-1 sm:row-start-auto">
										<span
											className="absolute inset-y-0 left-0 rounded-[4px]"
											style={{ background: g.color, width: `${width}%` }}
										/>
									</span>
									<span className="num text-right text-sm font-semibold">
										{r.value === null ? "—" : formatInt(r.value)}
									</span>
									<span
										className={cn(
											"num text-right text-xs",
											r.loss ? "text-destructive" : "text-muted-foreground",
										)}
									>
										{formatPct(r.fromPrev)}
										{r.loss && (
											<span className="border-destructive/50 ml-1.5 inline-block rounded-full border px-1.5 font-sans text-[10.5px] whitespace-nowrap max-sm:mt-0.5 max-sm:ml-auto max-sm:block max-sm:w-max">
												{LOSS_LABEL[r.loss]}
											</span>
										)}
									</span>
									<span className="num text-muted-foreground hidden text-right text-xs sm:block">
										{r.cost === null ? "—" : formatMoney(r.cost, currency)}
									</span>
								</li>
							);
						})}
					</ol>
				</section>
			))}
		</div>
	);
}
