import {
	ArrowDownRightIcon,
	ArrowUpRightIcon,
	CircleAlertIcon,
	InfoIcon,
	type LucideIcon,
	MinusIcon,
} from "lucide-react";
import { GlassCard } from "@/components/glass-card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type Delta, formatDelta } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";

const tones = {
	amber: "bg-amber/12 text-amber ring-amber/25",
	cyan: "bg-cyan/12 text-cyan ring-cyan/25",
	primary: "bg-primary/12 text-primary ring-primary/25",
} as const;

export function KpiCard({
	label,
	value,
	hint,
	warn = false,
	info,
	delta,
	icon: Icon,
	tone = "primary",
	className,
}: {
	className?: string;
	label: string;
	value: string;
	hint?: string;
	/** A nota é um aviso (o número está incompleto): âmbar, com ícone. */
	warn?: boolean;
	/** Definição da métrica (ⓘ) */
	info?: string;
	/** Variação vs período anterior; goodWhenUp define a cor */
	delta?: { value: Delta; goodWhenUp?: boolean };
	icon: LucideIcon;
	tone?: keyof typeof tones;
}) {
	const d = delta?.value ?? null;
	// "novo" = subiu a partir de zero.
	const up = d === "novo" || (typeof d === "number" && d > 0);
	const down = typeof d === "number" && d < 0;
	const good = up || down ? up === (delta?.goodWhenUp ?? true) : null;
	const DeltaIcon = up ? ArrowUpRightIcon : down ? ArrowDownRightIcon : MinusIcon;

	return (
		<GlassCard size="sm" className={cn("min-w-0 gap-2 px-4", className)}>
			<div className="flex items-center justify-between gap-2">
				<span className="text-muted-foreground flex min-w-0 items-center gap-1 text-[11px] leading-tight font-medium tracking-wide uppercase sm:text-xs">
					{label}
					{info && (
						<Tooltip>
							<TooltipTrigger asChild>
								<button
									type="button"
									aria-label={`O que é: ${label}`}
									className="hover:text-foreground -m-1 grid size-6 shrink-0 place-items-center rounded-md"
								>
									<InfoIcon className="size-3.5" />
								</button>
							</TooltipTrigger>
							<TooltipContent side="top" className="max-w-64 tracking-normal normal-case">
								{info}
							</TooltipContent>
						</Tooltip>
					)}
				</span>
				<span
					className={cn("grid size-7 shrink-0 place-items-center rounded-md ring-1", tones[tone])}
				>
					<Icon className="size-3.5" />
				</span>
			</div>
			{/* Número nunca quebra: valores longos usam fonte menor no celular */}
			<div
				className={cn(
					"num leading-tight font-semibold whitespace-nowrap",
					value.length <= 9 && "text-2xl xl:text-[1.65rem]",
					value.length > 9 &&
						value.length <= 13 &&
						"text-[1.05rem] min-[400px]:text-xl sm:text-2xl xl:text-[1.5rem]",
					value.length > 13 && "text-[0.95rem] min-[400px]:text-lg sm:text-xl xl:text-[1.35rem]",
				)}
			>
				{value}
			</div>
			{delta && (
				<div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs">
					<span
						className={cn(
							"inline-flex items-center gap-0.5 font-medium",
							good === true && "text-[var(--status-good)]",
							good === false && "text-destructive",
							good === null && "text-muted-foreground",
						)}
					>
						<DeltaIcon className="size-3.5" aria-hidden />
						<span className={cn(typeof d === "number" && "num")}>{formatDelta(d)}</span>
					</span>
					{d !== null && (
						<span
							className="text-muted-foreground whitespace-nowrap"
							title="Comparado com o período anterior (nos filtros de mês, os mesmos dias do mês anterior)"
						>
							vs anterior
						</span>
					)}
				</div>
			)}
			{hint && (
				<div
					className={cn(
						"text-xs",
						warn ? "text-amber flex items-start gap-1.5" : "text-muted-foreground",
					)}
				>
					{warn && <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
					<span>{hint}</span>
				</div>
			)}
		</GlassCard>
	);
}
