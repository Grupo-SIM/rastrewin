"use client";

import { LoaderCircleIcon, RotateCwIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { resendPurchase } from "@/app/painel/faturamento/admin-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PurchaseDetail } from "@/lib/dashboard/details";
import { formatMoney } from "@/lib/dashboard/format";
import { isBannerRejected } from "@/lib/sales/consent";
import { type DeliveryState, deliveryText, type Destination } from "@/lib/sales/delivery-state";
import { formatDateTime } from "@/lib/time";
import { JourneyLink } from "./back-button";
import { JsonBlock } from "./json-block";
import { BannerRejectedBadge, PurchaseStatus } from "./status-badge";

/*
 * Detalhe de uma venda (Resumo, Meta, GA4, Webhook). Usado no Faturamento e nas linhas Purchase da aba
 * Eventos; quem abre carrega o detalhe com loadPurchaseDetail e recarrega em onReload.
 */

/** Linha Meta/GA4 do Resumo: data do envio, ou a situação (próxima tentativa, desistiu, LGPD...). */
function deliveryLine(state: DeliveryState, destination: Destination, timeZone: string) {
	return state.kind === "enviado"
		? `Enviado em ${formatDateTime(state.at, timeZone)}`
		: deliveryText(state, destination, new Date(), timeZone);
}

/** "Reenviar agora" (só Administrador): não espera a próxima tentativa automática. */
function ResendBox({ purchaseId, onDone }: { purchaseId: number; onDone: () => void }) {
	const [pending, start] = useTransition();
	return (
		<div className="bg-muted/40 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
			<p className="text-muted-foreground min-w-[14rem] flex-1 text-sm">
				Já corrigiu o problema (ex.: token novo)? Reenvie agora em vez de esperar a próxima tentativa.
			</p>
			<Button
				type="button"
				size="sm"
				className="h-10"
				disabled={pending}
				onClick={() =>
					start(async () => {
						const result = await resendPurchase(purchaseId);
						if (result.ok) toast.success(result.message);
						else toast.error(result.error);
						onDone();
					})
				}
			>
				<RotateCwIcon className={pending ? "animate-spin" : undefined} aria-hidden />
				{pending ? "Reenviando..." : "Reenviar agora"}
			</Button>
		</div>
	);
}

const NO_PAYLOAD = "Nada registrado (o conteúdo do envio é apagado depois de 90 dias).";
export const MATCH_LABEL: Record<string, string> = {
	email: "Email",
	phone: "Telefone",
	trck_user_id: "Visitante (src)",
};
const PAYMENT_LABEL: Record<string, string> = { BOLETO: "Boleto", CREDIT_CARD: "Cartão", PIX: "PIX" };

export function PurchaseDetailDialog({
	open,
	onOpenChange,
	detail,
	loading,
	timeZone,
	onReload,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	detail: PurchaseDetail | null;
	loading: boolean;
	timeZone: string;
	/** Depois de "Reenviar agora": carregar o detalhe de novo. */
	onReload: () => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{detail ? (detail.product ?? "Compra") : "Compra"}</DialogTitle>
					<DialogDescription>
						Pedido, ligação com o visitante e o que foi enviado à Meta e ao GA4.
					</DialogDescription>
				</DialogHeader>
				{loading || !detail ? (
					<div className="text-muted-foreground grid place-items-center py-16">
						<LoaderCircleIcon className="size-5 animate-spin" />
					</div>
				) : (
					<Tabs defaultValue="resumo" className="min-w-0 gap-3">
						<TabsList className="h-10 w-max max-w-full overflow-x-auto">
							<TabsTrigger value="resumo">Resumo</TabsTrigger>
							<TabsTrigger value="meta">Meta</TabsTrigger>
							<TabsTrigger value="ga4">GA4</TabsTrigger>
							<TabsTrigger value="webhook">Webhook</TabsTrigger>
						</TabsList>
						<TabsContent value="resumo">
							<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
								<dt className="text-muted-foreground">Pedido</dt>
								<dd className="num break-all">{detail.transactionId}</dd>
								<dt className="text-muted-foreground">Status</dt>
								<dd className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
									<PurchaseStatus status={detail.status} />
									{isBannerRejected(detail.match) && <BannerRejectedBadge />}
								</dd>
								<dt className="text-muted-foreground">Valor</dt>
								<dd className="num">
									{formatMoney(detail.value, detail.currency)}
									{detail.netValue !== null && (
										<span className="text-muted-foreground">
											{" "}
											· líquido {formatMoney(detail.netValue, detail.currency)}
										</span>
									)}
								</dd>
								<dt className="text-muted-foreground">Pagamento</dt>
								<dd>
									{detail.paymentMethod
										? (PAYMENT_LABEL[detail.paymentMethod] ?? detail.paymentMethod)
										: "—"}
								</dd>
								<dt className="text-muted-foreground">Data da venda</dt>
								<dd className="num">
									{detail.occurredAt ? formatDateTime(detail.occurredAt, timeZone) : "—"}
								</dd>
								{detail.refundedAt && (
									<>
										<dt className="text-muted-foreground">Reembolso</dt>
										<dd className="num">{formatDateTime(detail.refundedAt, timeZone)}</dd>
									</>
								)}
								<dt className="text-muted-foreground">Comprador</dt>
								<dd className="break-all">{detail.email ?? "—"}</dd>
								<dt className="text-muted-foreground">Visitante</dt>
								<dd className="break-all">
									{detail.trckUserId ? (
										<>
											<span className="num">{detail.trckUserId}</span>{" "}
											<JourneyLink
												href={`/painel/visitante/${encodeURIComponent(detail.trckUserId)}`}
												className="text-primary text-xs whitespace-nowrap underline-offset-4 hover:underline"
											>
												Ver jornada →
											</JourneyLink>
										</>
									) : (
										"Não ligada a um visitante"
									)}
								</dd>
								<dt className="text-muted-foreground">Ligada por</dt>
								<dd>
									{(() => {
										const m = detail.match as {
											found?: boolean;
											by?: string;
											reason?: string;
										} | null;
										return m?.found
											? `${MATCH_LABEL[m.by ?? ""] ?? m.by} — ${m.reason}`
											: `Não ligada — ${m?.reason ?? "sem dados"}`;
									})()}
								</dd>
								<dt className="text-muted-foreground">Origem</dt>
								<dd className="break-all">
									{[
										detail.utmSource,
										detail.utmMedium,
										detail.utmCampaign,
										detail.utmTerm,
										detail.utmContent,
									]
										.filter(Boolean)
										.join(" · ") || "—"}
								</dd>
								<dt className="text-muted-foreground">Afiliado</dt>
								<dd className="break-all">
									{detail.affiliateCode ? (
										<>
											<span className="font-medium">
												{detail.affiliateName ?? detail.affiliateCode}
											</span>
											{detail.affiliateName && (
												<span className="text-muted-foreground ml-1.5 font-mono text-xs">
													{detail.affiliateCode}
												</span>
											)}
											{detail.affiliateCommission !== null && (
												<span className="text-muted-foreground">
													{" "}
													· comissão{" "}
													<span className="num">
														{formatMoney(
															detail.affiliateCommission,
															detail.currency,
														)}
													</span>
													{(detail.status === "refunded" ||
														detail.status === "chargeback") &&
														" (revertida: a receita da venda não é reescrita)"}
												</span>
											)}
										</>
									) : (
										"—"
									)}
								</dd>
								<dt className="text-muted-foreground">Meta</dt>
								<dd>{deliveryLine(detail.delivery.meta, "meta", timeZone)}</dd>
								<dt className="text-muted-foreground">GA4</dt>
								<dd>
									{deliveryLine(detail.delivery.ga4, "ga4", timeZone)}
									{detail.refundSentAt &&
										` · refund em ${formatDateTime(detail.refundSentAt, timeZone)}`}
								</dd>
								{detail.lastDeliveryError && (
									<>
										<dt className="text-muted-foreground">Último erro</dt>
										<dd className="text-destructive">{detail.lastDeliveryError}</dd>
									</>
								)}
							</dl>
							{detail.delivery.canResend && (
								<ResendBox purchaseId={detail.id} onDone={onReload} />
							)}
						</TabsContent>
						<TabsContent value="meta" className="flex flex-col gap-2">
							<h3 className="text-muted-foreground text-xs font-medium">
								Enviado (Conversions API)
							</h3>
							<JsonBlock value={detail.payloadMeta} empty={NO_PAYLOAD} />
							<h3 className="text-muted-foreground text-xs font-medium">
								Resposta de cada pixel
							</h3>
							<JsonBlock value={detail.responseMeta} empty={NO_PAYLOAD} />
						</TabsContent>
						<TabsContent value="ga4" className="flex flex-col gap-2">
							<h3 className="text-muted-foreground text-xs font-medium">
								Enviado (Measurement Protocol)
							</h3>
							<JsonBlock value={detail.payloadGa4} empty={NO_PAYLOAD} />
							<h3 className="text-muted-foreground text-xs font-medium">
								Resposta de cada propriedade
							</h3>
							<JsonBlock value={detail.responseGa4} empty={NO_PAYLOAD} />
							{detail.refundResponseGa4 !== null && (
								<>
									<h3 className="text-muted-foreground text-xs font-medium">
										Reembolso (refund)
									</h3>
									<JsonBlock value={detail.refundResponseGa4} />
								</>
							)}
						</TabsContent>
						<TabsContent value="webhook">
							{detail.webhookHidden ? (
								<p className="text-muted-foreground bg-muted/40 rounded-lg px-3 py-2 text-sm">
									Disponível só para Administrador: o corpo do webhook traz nome, e-mail e
									telefone completos do comprador.
								</p>
							) : (
								<JsonBlock value={detail.webhookRaw} />
							)}
						</TabsContent>
					</Tabs>
				)}
			</DialogContent>
		</Dialog>
	);
}
