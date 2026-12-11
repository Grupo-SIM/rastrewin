"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatInt, formatPct, ratio } from "@/lib/dashboard/format";

/*
 * Funil por PESSOAS (card da Visão geral): barras horizontais com rampa ORDINAL de um tom (6 passos,
 * validada com --ordinal), % da etapa anterior ao lado e % do topo no tooltip. Cada etapa conta quem fez
 * a ação no período (plano 0013, D1), então uma etapa pode passar de 100% da anterior.
 */
const RAMP = [1, 2, 3, 4, 5, 6].map(i => `var(--viz-fun-${i})`);

/** Cor da etapa i de n: espalha as etapas pela rampa inteira. */
export const rampColor = (i: number, n: number) =>
	RAMP[n <= 1 ? 0 : Math.round((i * (RAMP.length - 1)) / (n - 1))];

export interface FunnelStep {
	label: string;
	value: number;
	/** Subtítulo curto abaixo do rótulo (ex.: "Pix ou cartão"). */
	hint?: string;
}

export function Funnel({ steps }: { steps: FunnelStep[] }) {
	const top = Math.max(0, ...steps.map(s => s.value));
	const first = steps[0]?.value ?? 0;
	return (
		<ol className="flex flex-col gap-3">
			{steps.map((step, i) => {
				const prev = i === 0 ? null : steps[i - 1].value;
				const fromPrev = prev === null ? null : ratio(step.value, prev);
				const fromTop = ratio(step.value, first);
				const width = top ? Math.max(step.value ? 1.5 : 0, (step.value / top) * 100) : 0;
				const over = fromPrev !== null && fromPrev > 1;
				return (
					<li key={step.label}>
						<Tooltip>
							<TooltipTrigger asChild>
								<div className="focus-visible:ring-ring/50 grid grid-cols-[7rem_1fr] items-center gap-3 rounded-md outline-none focus-visible:ring-3 sm:grid-cols-[7.5rem_1fr_9.5rem]">
									<span className="text-muted-foreground text-sm leading-tight">
										{step.label}
										{step.hint && (
											<span className="block text-[11px] opacity-80">{step.hint}</span>
										)}
									</span>
									<span className="bg-muted/50 relative h-6 overflow-hidden rounded-[4px]">
										<span
											className="absolute inset-y-0 left-0 rounded-[4px]"
											style={{
												background: rampColor(i, steps.length),
												width: `${width}%`,
											}}
										/>
									</span>
									<span className="col-start-2 flex items-baseline justify-between gap-2 text-sm sm:col-start-3 sm:justify-end">
										<span className="num font-semibold">{formatInt(step.value)}</span>
										{fromPrev !== null && (
											<span className="num text-muted-foreground text-xs">
												{formatPct(fromPrev)} da etapa
											</span>
										)}
									</span>
								</div>
							</TooltipTrigger>
							<TooltipContent side="top" className="max-w-72">
								<span className="num font-semibold">{formatInt(step.value)}</span>
								<span className="ml-1.5 opacity-75">
									{step.label} · {formatPct(fromTop)} do topo
									{fromPrev !== null ? ` · ${formatPct(fromPrev)} da etapa anterior` : ""}
								</span>
								{over && (
									<span className="mt-1 block opacity-75">
										Mais que a etapa anterior: cada etapa conta quem fez a ação no
										período, e algumas pessoas chegaram aqui sem passar pela anterior.
									</span>
								)}
							</TooltipContent>
						</Tooltip>
					</li>
				);
			})}
		</ol>
	);
}
