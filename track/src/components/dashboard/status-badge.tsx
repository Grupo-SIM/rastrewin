import {
	CircleAlertIcon,
	CircleCheckIcon,
	CircleDashedIcon,
	CircleXIcon,
	ClockIcon,
	FlaskConicalIcon,
	RefreshCwIcon,
	ShieldOffIcon,
	Undo2Icon,
	UserXIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* Status SEMPRE com ícone + rótulo (nunca só cor). Cores de status reservadas. */
const PURCHASE: Record<string, { label: string; icon: typeof CircleCheckIcon; color: string }> = {
	approved: { color: "var(--status-good)", icon: CircleCheckIcon, label: "Aprovada" },
	chargeback: { color: "var(--status-critical)", icon: CircleXIcon, label: "Chargeback" },
	declined: { color: "var(--muted-foreground)", icon: CircleXIcon, label: "Recusada" },
	expired: { color: "var(--muted-foreground)", icon: CircleDashedIcon, label: "Expirada" },
	pending: { color: "var(--muted-foreground)", icon: ClockIcon, label: "Pendente" },
	refund_requested: { color: "var(--status-warning)", icon: CircleAlertIcon, label: "Em mediação" },
	refunded: { color: "var(--status-serious)", icon: Undo2Icon, label: "Reembolsada" },
};

interface DeliverySpec {
	label: string;
	icon: typeof CircleCheckIcon;
	color: string;
	short?: string;
}

/** `short`: rótulo da coluna Envio do Faturamento (`compact`); o texto completo fica no título e no leitor de tela. */
const DELIVERY: Record<string, DeliverySpec> = {
	erro: { color: "var(--status-critical)", icon: CircleXIcon, label: "Erro" },
	expirado: { color: "var(--muted-foreground)", icon: ClockIcon, label: "Expirado" },
	ok: { color: "var(--status-good)", icon: CircleCheckIcon, label: "Enviado" },
	pendente: { color: "var(--muted-foreground)", icon: CircleDashedIcon, label: "Sem envio" },
	// Não enviada por LGPD (NOT_SENT em revenue.ts).
	recusou: {
		color: "var(--muted-foreground)",
		icon: ShieldOffIcon,
		label: "Recusou o rastreio (não enviada)",
		short: "Recusou",
	},
	renovacao: {
		color: "var(--muted-foreground)",
		icon: RefreshCwIcon,
		label: "Renovação (não enviada)",
		short: "Renovação",
	},
	sem_consentimento: {
		color: "var(--muted-foreground)",
		icon: ShieldOffIcon,
		label: "Sem consentimento (não enviada)",
		short: "Sem aceite",
	},
	sem_visitante: {
		color: "var(--muted-foreground)",
		icon: UserXIcon,
		label: "Sem visitante (não enviada)",
		short: "Sem visitante",
	},
	// Modo teste (plano 0008): visitante da equipe, nada vai à Meta nem ao GA4.
	teste: { color: "var(--test)", icon: FlaskConicalIcon, label: "Teste (sem envio)", short: "Teste" },
};

function Badge({
	spec,
	className,
}: {
	spec: { label: string; icon: typeof CircleCheckIcon; color: string };
	className?: string;
}) {
	const Icon = spec.icon;
	return (
		<span
			className={cn("inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap", className)}
		>
			<Icon className="size-3.5 shrink-0" style={{ color: spec.color }} aria-hidden />
			{spec.label}
		</span>
	);
}

export function PurchaseStatus({ status, className }: { status: string; className?: string }) {
	return (
		<Badge
			spec={
				PURCHASE[status] ?? {
					color: "var(--muted-foreground)",
					icon: CircleDashedIcon,
					label: status,
				}
			}
			className={className}
		/>
	);
}

/** O comprador clicou em "Recusar" no banner de cookies na visita da compra (LGPD). Fica ao lado do status. */
const BANNER_REJECTED = { color: "var(--status-warning)", icon: ShieldOffIcon, label: "Banner recusado" };

export function BannerRejectedBadge({ className }: { className?: string }) {
	return <Badge spec={BANNER_REJECTED} className={className} />;
}

/** Etiqueta TESTE ao lado do visitante/venda de teste (plano 0008). Texto + cor, nunca só cor. */
export function TestChip({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center rounded-full border px-1.5 text-[10px] leading-4 font-semibold tracking-wide",
				className,
			)}
			style={{ borderColor: "color-mix(in srgb, var(--test) 45%, transparent)", color: "var(--test)" }}
		>
			TESTE
		</span>
	);
}

export function DeliveryStatus({
	status,
	compact,
	className,
}: {
	status: string;
	/** Rótulo curto (tabela do Faturamento); o completo aparece ao passar o mouse. */
	compact?: boolean;
	className?: string;
}) {
	const spec = DELIVERY[status] ?? DELIVERY.pendente;
	if (!compact || !spec.short) return <Badge spec={spec} className={className} />;
	const Icon = spec.icon;
	return (
		<span
			title={spec.label}
			className={cn("inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap", className)}
		>
			<Icon className="size-3.5 shrink-0" style={{ color: spec.color }} aria-hidden />
			<span aria-hidden>{spec.short}</span>
			<span className="sr-only">{spec.label}</span>
		</span>
	);
}

export const PURCHASE_STATUS_LABEL = Object.fromEntries(
	Object.entries(PURCHASE).map(([k, v]) => [k, v.label]),
);
