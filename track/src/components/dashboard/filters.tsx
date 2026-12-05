"use client";

import { CalendarIcon, ChevronDownIcon, CircleAlertIcon, SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
	createContext,
	type FormEvent,
	type ReactNode,
	use,
	useEffect,
	useRef,
	useState,
	useTransition,
} from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { adAccountNote, type AdAccountOption, NO_AD_ACCOUNT } from "@/lib/dashboard/ad-account";
import { ANY_AFFILIATE, NO_AFFILIATE } from "@/lib/dashboard/affiliate";
import { parseEventTypes, serializeEventTypes } from "@/lib/dashboard/event-types";
import { formatDayLong } from "@/lib/dashboard/format";
import { DEFAULT_PRESET, MAX_CUSTOM_DAYS, PRESETS, resolvePeriod } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";

/*
 * Filtros do painel: acima de tudo o que eles afetam; estado na URL (link compartilhável).
 * Layout pela largura da própria barra (container query): larga = tudo numa linha, as caixas dividem a
 * largura; estreita (celular, tablet) = grade de 2 colunas iguais, e a última caixa de um número ímpar
 * ocupa a linha inteira. Toda caixa da barra usa `box` e tem 40 px de altura.
 * Ao trocar, o conteúdo antigo fica na tela com opacidade reduzida até o novo chegar (sem piscar).
 */

interface Ctx {
	pending: boolean;
	setParams: (update: Record<string, string | null>) => void;
}
const FiltersContext = createContext<Ctx | null>(null);

export function FiltersProvider({ children }: { children: ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const [pending, startTransition] = useTransition();

	function setParams(update: Record<string, string | null>) {
		const next = new URLSearchParams(params.toString());
		for (const [k, v] of Object.entries(update)) {
			if (v === null || v === "") next.delete(k);
			else next.set(k, v);
		}
		if (!("page" in update)) next.delete("page"); // filtro novo volta para a página 1
		const qs = next.toString();
		startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
	}

	return <FiltersContext value={{ pending, setParams }}>{children}</FiltersContext>;
}

export function useFilters() {
	const ctx = use(FiltersContext);
	if (!ctx) throw new Error("useFilters precisa de <FiltersProvider>");
	return ctx;
}

/** Área de conteúdo que "esmaece" enquanto os dados novos carregam. */
export function PendingArea({ children, className }: { children: ReactNode; className?: string }) {
	const { pending } = useFilters();
	return (
		<div
			aria-busy={pending}
			className={cn("transition-opacity duration-200", pending && "opacity-50", className)}
		>
			{children}
		</div>
	);
}

/**
 * Barra de filtros. `end` (ex.: a chave "Mostrar testes") não é caixa: fica no fim da linha só quando
 * sobra largura (6xl); antes disso, numa linha própria abaixo das caixas, para não apertá-las.
 */
export function FiltersBar({ children, end }: { children?: ReactNode; end?: ReactNode }) {
	return (
		<div className="@container flex flex-col gap-2">
			<div
				role="search"
				aria-label="Filtros"
				className="flex flex-col gap-2 @6xl:flex-row @6xl:items-center"
			>
				<div className="grid grid-cols-2 gap-2 @4xl:flex @4xl:min-w-0 @4xl:flex-1 @4xl:items-center [&>*:last-child:nth-child(odd)]:col-span-2">
					<PeriodFilter />
					{children}
				</div>
				{end}
			</div>
			<ClippedPeriodNote />
		</div>
	);
}

/** Período personalizado maior que o limite: diz quais dias estão valendo (mesma regra do servidor). */
function ClippedPeriodNote() {
	const params = useSearchParams();
	const period = resolvePeriod(
		{ ate: params.get("ate"), de: params.get("de"), periodo: params.get("periodo") },
		"UTC", // o personalizado são datas fixas: o fuso não muda o resultado
	);
	if (!period.clipped) return null;
	return (
		<p className="text-amber flex items-start gap-1.5 text-xs">
			<CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
			<span>
				O período vai até {MAX_CUSTOM_DAYS} dias. Mostrando os mais recentes:{" "}
				{formatDayLong(period.from)} a {formatDayLong(period.to)}.
			</span>
		</p>
	);
}

// data-[size=default]:h-10 vence o h-8 padrão do SelectTrigger (o seletor de atributo ganha do h-10 sozinho):
// todas as caixas da barra ficam com 40 px, como a busca, as datas e "Aplicar". Texto comprido: reticências.
/**
 * Caixa da barra: célula da grade na tela estreita. Na larga, parte da largura do próprio texto, divide a
 * sobra com as outras e para em 14rem (com poucas caixas, elas não esticam pela tela toda).
 */
const box = "w-full min-w-0 @4xl:w-auto @4xl:min-w-24 @4xl:flex-auto @4xl:max-w-56";
const trigger = cn(
	box,
	"bg-card/60 h-10 data-[size=default]:h-10 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate",
);

export function PeriodFilter() {
	const params = useSearchParams();
	const current = params.get("periodo") ?? DEFAULT_PRESET;
	const de = params.get("de") ?? "";
	const ate = params.get("ate") ?? "";
	// A chave refaz o seletor quando o período da URL muda (menu, logo, voltar do navegador): o Next 16
	// guarda o estado de páginas já visitadas, e o seletor mostrava o período anterior (ver SearchFilter).
	return <PeriodSelect key={`${current}|${de}|${ate}`} current={current} initialDe={de} initialAte={ate} />;
}

function PeriodSelect({
	current,
	initialDe,
	initialAte,
}: {
	current: string;
	initialDe: string;
	initialAte: string;
}) {
	const { setParams } = useFilters();
	const [custom, setCustom] = useState(current === "custom");
	const [de, setDe] = useState(initialDe);
	const [ate, setAte] = useState(initialAte);

	// Ao sair da página (o Next 16 a esconde, sem desmontar), o que foi escolhido e não aplicado é
	// descartado: na volta, o seletor mostra o período que está valendo.
	useEffect(
		() => () => {
			setCustom(current === "custom");
			setDe(initialDe);
			setAte(initialAte);
		},
		[current, initialDe, initialAte],
	);

	return (
		<>
			<Select
				value={custom ? "custom" : current}
				onValueChange={v => {
					if (v === "custom") return setCustom(true);
					setCustom(false);
					setParams({ ate: null, de: null, periodo: v });
				}}
			>
				<SelectTrigger aria-label="Período" className={trigger}>
					<CalendarIcon className="text-muted-foreground size-4" />
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{PRESETS.map(p => (
						<SelectItem key={p.key} value={p.key}>
							{p.label}
						</SelectItem>
					))}
					<SelectItem value="custom">Personalizado…</SelectItem>
				</SelectContent>
			</Select>
			{custom && (
				// `contents`: as datas e "Aplicar" viram caixas da própria barra (grade ou linha).
				<form
					className="contents"
					onSubmit={e => {
						e.preventDefault();
						if (de && ate && de <= ate) setParams({ ate, de, periodo: "custom" });
					}}
				>
					<Input
						type="date"
						aria-label="De"
						value={de}
						max={ate || undefined}
						onChange={e => setDe(e.target.value)}
						className={cn(box, "h-10")}
					/>
					{/* Na grade do celular as datas ficam lado a lado, sem o "até". */}
					<span className="text-muted-foreground hidden text-sm @4xl:inline">até</span>
					<Input
						type="date"
						aria-label="Até"
						value={ate}
						min={de || undefined}
						onChange={e => setAte(e.target.value)}
						className={cn(box, "h-10")}
					/>
					<Button
						type="submit"
						variant="outline"
						className="h-10 w-full @4xl:w-auto"
						disabled={!de || !ate || de > ate}
					>
						Aplicar
					</Button>
				</form>
			)}
		</>
	);
}

export function SelectFilter({
	name,
	label,
	options,
	allLabel,
}: {
	name: string;
	label: string;
	options: { value: string; label: string }[];
	allLabel?: string;
}) {
	const { setParams } = useFilters();
	const params = useSearchParams();
	const ALL = "__all__";
	return (
		<Select
			value={params.get(name) || ALL}
			onValueChange={v => setParams({ [name]: v === ALL ? null : v })}
		>
			<SelectTrigger aria-label={label} className={trigger}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
				{options.map(o => (
					<SelectItem key={o.value} value={o.value}>
						{o.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

/**
 * Filtro "Afiliado" (?afiliado=~sem | ~todos | CODE; sem o parâmetro = tudo): "Geral" (padrão, tudo),
 * "Afiliados" (só o que veio de algum afiliado), "Sem afiliados" e, sob o título Por afiliado, cada
 * um pelo nome (código apagado à direita; sem nome, só o código).
 */
export function AffiliateFilter({ options }: { options: { code: string; name: string | null }[] }) {
	const { setParams } = useFilters();
	const params = useSearchParams();
	const ALL = "__all__";
	return (
		<Select
			value={params.get("afiliado") || ALL}
			onValueChange={v => setParams({ afiliado: v === ALL ? null : v })}
		>
			<SelectTrigger aria-label="Afiliado" className={trigger}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ALL}>Geral</SelectItem>
				<SelectItem value={ANY_AFFILIATE}>Afiliados</SelectItem>
				<SelectItem value={NO_AFFILIATE}>Sem afiliados</SelectItem>
				{options.length > 0 && (
					<>
						<SelectSeparator />
						<SelectGroup className="p-0">
							<SelectLabel>Por afiliado</SelectLabel>
							{options.map(o => (
								<SelectItem key={o.code} value={o.code} aside={o.name ? o.code : undefined}>
									{o.name ?? o.code}
								</SelectItem>
							))}
						</SelectGroup>
					</>
				)}
			</SelectContent>
		</Select>
	);
}

/**
 * Filtro "Conta de anúncios" (?conta=ID | ~sem; sem o parâmetro = todas): cada conta cadastrada, com a
 * situação ao lado quando há (desligada no painel, desativada na Meta), e "Sem conta identificada"
 * (`withNone`; Campanhas não a tem). Com menos de 2 contas não aparece. Valor que o menu não tem
 * (ex.: conta desligada, ao chegar em Campanhas) mostra "Todas as contas", que é o que a página usa.
 */
export function AdAccountFilter({
	options,
	withNone = true,
}: {
	options: AdAccountOption[];
	withNone?: boolean;
}) {
	const { setParams } = useFilters();
	const current = useSearchParams().get("conta");
	const ALL = "__all__";
	if (options.length < 2) return null;
	const known = options.some(o => o.adAccountId === current) || (withNone && current === NO_AD_ACCOUNT);
	return (
		<Select
			value={known && current ? current : ALL}
			onValueChange={v => setParams({ conta: v === ALL ? null : v })}
		>
			<SelectTrigger aria-label="Conta de anúncios" className={trigger}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ALL}>Todas as contas</SelectItem>
				<SelectSeparator />
				<SelectGroup className="p-0">
					<SelectLabel>Por conta</SelectLabel>
					{options.map(o => (
						<SelectItem
							key={o.adAccountId}
							value={o.adAccountId}
							aside={adAccountNote(o) ?? undefined}
						>
							{o.label}
						</SelectItem>
					))}
				</SelectGroup>
				{withNone && (
					<>
						<SelectSeparator />
						<SelectItem value={NO_AD_ACCOUNT}>Sem conta identificada</SelectItem>
					</>
				)}
			</SelectContent>
		</Select>
	);
}

/**
 * Filtro de tipo de evento com várias opções marcadas (?tipo=A,B). Marcar/desmarcar não recarrega
 * a cada clique: aplica ao fechar o menu (ou em "Aplicar"), numa única navegação.
 */
export function EventTypesFilter({ options }: { options: string[] }) {
	const { setParams } = useFilters();
	const applied = parseEventTypes(useSearchParams().get("tipo"));
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState<string[]>(applied);
	// Tipo marcado que não existe no período atual continua na lista, para poder desmarcar.
	const all = [...options, ...applied.filter(t => !options.includes(t))];

	function apply(next: string[]) {
		const value = serializeEventTypes(all.filter(t => next.includes(t)));
		if (value !== serializeEventTypes(applied)) setParams({ tipo: value });
	}
	function onOpenChange(next: boolean) {
		if (next) setDraft(applied);
		else apply(draft);
		setOpen(next);
	}
	const toggle = (t: string, on: boolean) => setDraft(d => (on ? [...d, t] : d.filter(x => x !== t)));

	const label =
		applied.length === 0
			? "Todos os eventos"
			: applied.length === 1
				? applied[0]
				: `${applied.length} tipos de evento`;

	return (
		<DropdownMenu open={open} onOpenChange={onOpenChange}>
			<DropdownMenuTrigger
				aria-label={`Tipo de evento: ${applied.length ? applied.join(", ") : "todos"}`}
				className={cn(
					trigger,
					"border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex items-center justify-between gap-1.5 rounded-lg border py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3",
				)}
			>
				<span className="truncate">{label}</span>
				<ChevronDownIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-60">
				<DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
					Marque um ou mais tipos
				</DropdownMenuLabel>
				{all.length ? (
					all.map(t => (
						<DropdownMenuCheckboxItem
							key={t}
							checked={draft.includes(t)}
							onCheckedChange={on => toggle(t, on === true)}
							onSelect={e => e.preventDefault()}
							className="min-h-9"
						>
							{t}
						</DropdownMenuCheckboxItem>
					))
				) : (
					<p className="text-muted-foreground px-2 py-1.5 text-sm">Nenhum evento no período</p>
				)}
				<DropdownMenuSeparator />
				<div className="flex gap-2 p-1">
					<Button
						variant="ghost"
						className="h-9 flex-1"
						disabled={!draft.length}
						onClick={() => setDraft([])}
					>
						Limpar
					</Button>
					<Button className="h-9 flex-1" onClick={() => onOpenChange(false)}>
						Aplicar
					</Button>
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** Chave "Mostrar testes" (?testes=ocultar esconde os eventos de visitante de teste; padrão: mostra). */
export function ShowTestsFilter() {
	const { setParams } = useFilters();
	const show = useSearchParams().get("testes") !== "ocultar";
	return (
		// Vai no `end` da FiltersBar: no fim da linha quando sobra largura; senão, numa linha própria.
		<div className="flex h-10 shrink-0 items-center gap-2 px-1 @6xl:ml-auto">
			<Switch
				id="mostrar-testes"
				checked={show}
				onCheckedChange={on => setParams({ testes: on ? null : "ocultar" })}
			/>
			<label
				htmlFor="mostrar-testes"
				className="text-muted-foreground cursor-pointer text-sm whitespace-nowrap"
			>
				Mostrar testes
			</label>
		</div>
	);
}

export function SearchFilter({ placeholder }: { placeholder: string }) {
	// A chave refaz o campo quando a busca da URL muda: o Next 16 guarda o estado de páginas já
	// visitadas, então sem isso o campo mostrava o texto antigo (ex.: link com ?q= vindo da Jornada).
	const q = useSearchParams().get("q") ?? "";
	return <SearchInput key={q} initial={q} placeholder={placeholder} />;
}

function SearchInput({ initial, placeholder }: { initial: string; placeholder: string }) {
	const { setParams } = useFilters();
	const [value, setValue] = useState(initial);
	function submit(e: FormEvent) {
		e.preventDefault();
		setParams({ q: value.trim() || null });
	}
	return (
		<form onSubmit={submit} className={cn(box, "relative @4xl:max-w-xs @4xl:flex-[2_1_auto]")}>
			<SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
			<Input
				type="search"
				aria-label={placeholder}
				placeholder={placeholder}
				value={value}
				onChange={e => setValue(e.target.value)}
				className="bg-card/60 h-10 pl-9"
			/>
		</form>
	);
}

export function Pagination({ page, total, pageSize }: { page: number; total: number; pageSize: number }) {
	const { setParams } = useFilters();
	const navRef = useRef<HTMLElement>(null);
	const pages = Math.max(1, Math.ceil(total / pageSize));
	if (pages <= 1) return null;

	// Quem clica em "Próxima" no fim de uma lista longa volta ao topo do cartão para ler a nova página
	// desde o começo (descontando a barra fixa do topo no celular).
	function go(to: number) {
		setParams({ page: String(to) });
		const card = navRef.current?.closest<HTMLElement>("[data-slot=card]");
		if (!card) return;
		const top = card.getBoundingClientRect().top;
		if (top < 0) window.scrollTo({ behavior: "smooth", top: window.scrollY + top - 80 });
	}

	return (
		<nav
			ref={navRef}
			aria-label="Paginação"
			className="flex items-center justify-between gap-3 pt-2 text-sm"
		>
			<span className="text-muted-foreground">
				Página <span className="num">{page}</span> de <span className="num">{pages}</span>
			</span>
			<div className="flex gap-2">
				<Button variant="outline" className="h-10" disabled={page <= 1} onClick={() => go(page - 1)}>
					Anterior
				</Button>
				<Button
					variant="outline"
					className="h-10"
					disabled={page >= pages}
					onClick={() => go(page + 1)}
				>
					Próxima
				</Button>
			</div>
		</nav>
	);
}
