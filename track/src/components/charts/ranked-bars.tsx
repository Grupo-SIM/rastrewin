"use client";

import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatPct, formatValue, type ValueKind } from "@/lib/dashboard/format";

/*
 * Barras horizontais ordenadas, UMA cor (comparar magnitude entre categorias sem ordem natural).
 * Barra <= 20px, ponta arredondada 4px, valor na ponta, tooltip por barra (o hit target é a linha toda).
 */
export function RankedBars({
	items,
	color = "var(--viz-1)",
	kind = "int",
	currency = "BRL",
	max: maxItems = 12,
	moreNoun,
}: {
	items: { label: string; value: number }[];
	color?: string;
	kind?: ValueKind;
	currency?: string;
	max?: number;
	/** Com mais itens que `max`: botão "Mostrar mais N <moreNoun>" abre o resto (sem ele, os demais ficam de fora). */
	moreNoun?: string;
}) {
	const [expanded, setExpanded] = useState(false);
	const format = (n: number) => formatValue(n, kind, currency);
	const hidden = Math.max(0, items.length - maxItems);
	const shown = moreNoun && expanded ? items : items.slice(0, maxItems);
	const top = Math.max(1, ...shown.map(i => i.value));
	const total = items.reduce((s, i) => s + i.value, 0);
	if (!shown.length)
		return <p className="text-muted-foreground py-8 text-center text-sm">Sem dados no período</p>;

	return (
		<div className="flex flex-col gap-2">
			<ul className="flex flex-col gap-1.5">
				{shown.map((item, i) => (
					// Rótulos podem repetir (dois afiliados com o mesmo nome): a chave leva a posição.
					<li key={`${i}-${item.label}`}>
						<Tooltip>
							<TooltipTrigger asChild>
								<div className="group hover:bg-accent/60 focus-visible:ring-ring/50 grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 rounded-md px-1 py-1 outline-none focus-visible:ring-3 md:grid-cols-[minmax(6rem,14rem)_1fr_auto]">
									<span className="truncate text-sm">{item.label}</span>
									<span className="bg-muted/50 h-4 rounded-r-[4px]" aria-hidden>
										<span
											className="block h-full rounded-r-[4px] transition-[filter] group-hover:brightness-110"
											style={{
												background: color,
												width: `${Math.max(1, (item.value / top) * 100)}%`,
											}}
										/>
									</span>
									<span className="num min-w-12 text-right text-sm">
										{format(item.value)}
									</span>
								</div>
							</TooltipTrigger>
							<TooltipContent side="top">
								<span className="num font-semibold">{format(item.value)}</span>
								<span className="ml-1.5 opacity-75">
									{item.label} · {formatPct(total ? item.value / total : null)} do total
								</span>
							</TooltipContent>
						</Tooltip>
					</li>
				))}
			</ul>
			{moreNoun && hidden > 0 && (
				<button
					type="button"
					aria-expanded={expanded}
					onClick={() => setExpanded(v => !v)}
					className="text-muted-foreground hover:text-foreground hover:bg-accent/60 focus-visible:ring-ring/50 inline-flex min-h-11 items-center justify-center gap-1 rounded-md border border-dashed px-3 text-sm outline-none focus-visible:ring-3"
				>
					{expanded ? (
						<>
							Mostrar menos <ChevronUpIcon className="size-4" aria-hidden />
						</>
					) : (
						<>
							Mostrar mais {hidden} {moreNoun}{" "}
							<ChevronDownIcon className="size-4" aria-hidden />
						</>
					)}
				</button>
			)}
		</div>
	);
}
