"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { loadPurchaseDetail } from "@/app/painel/faturamento/actions";
import type { PurchaseDetail } from "@/lib/dashboard/details";
import { formatMoney } from "@/lib/dashboard/format";
import type { PurchaseRow } from "@/lib/dashboard/revenue";
import { formatDateTime } from "@/lib/time";
import { MATCH_LABEL, PurchaseDetailDialog } from "./purchase-detail-dialog";
import { BannerRejectedBadge, DeliveryStatus, PurchaseStatus, TestChip } from "./status-badge";

export function PurchasesTable({ rows, timeZone }: { rows: PurchaseRow[]; timeZone: string }) {
	const [open, setOpen] = useState(false);
	const [detail, setDetail] = useState<PurchaseDetail | null>(null);
	const [loading, startLoading] = useTransition();

	function show(row: PurchaseRow) {
		setDetail(null);
		setOpen(true);
		startLoading(async () => setDetail(await loadPurchaseDetail(row.id)));
	}

	if (!rows.length)
		return (
			<p className="text-muted-foreground py-10 text-center text-sm">
				Nenhuma compra com esses filtros.
			</p>
		);
	const origin = (r: PurchaseRow) => [r.utmSource, r.utmCampaign].filter(Boolean).join(" · ") || "—";
	// "dd/mm/aaaa, hh:mm" em duas linhas: a coluna Data fica estreita e a tabela cabe sem rolagem.
	const dateTime = (r: PurchaseRow) => {
		const text = formatDateTime(r.date, timeZone);
		const cut = text.lastIndexOf(", ");
		return cut < 0 ? [text, ""] : [text.slice(0, cut), text.slice(cut + 2)];
	};

	return (
		<>
			<div className="hidden overflow-x-auto md:block">
				<table className="w-full text-sm">
					<thead>
						<tr className="text-muted-foreground border-b text-left text-xs">
							<th scope="col" className="py-2 pr-3 font-medium">
								Data
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Produto / pedido
							</th>
							<th scope="col" className="py-2 pr-3 text-right font-medium">
								Valor
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Status
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Origem
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Afiliado
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Ligada por
							</th>
							<th scope="col" className="py-2 pr-3 font-medium">
								Envio
							</th>
							<th scope="col" className="py-2">
								<span className="sr-only">Detalhes</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{rows.map(r => (
							<tr
								key={r.id}
								className="hover:bg-accent/50 cursor-pointer border-b last:border-0"
								onClick={() => show(r)}
							>
								<td className="num text-muted-foreground py-2 pr-3 whitespace-nowrap">
									<span className="block">{dateTime(r)[0]}</span>
									<span className="block text-xs opacity-80">{dateTime(r)[1]}</span>
								</td>
								<td className="max-w-44 py-2 pr-3">
									<span className="block truncate font-medium">{r.product ?? "—"}</span>
									<span className="num text-muted-foreground block truncate text-xs">
										{r.transactionId}
									</span>
								</td>
								<td className="num py-2 pr-3 text-right whitespace-nowrap">
									{formatMoney(r.value, r.currency)}
								</td>
								<td className="py-2 pr-3">
									{/* Ao lado do status em tela larga; embaixo dele se faltar espaço (a tabela não estoura). */}
									<span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 2xl:flex-nowrap">
										<PurchaseStatus status={r.status} />
										{r.isTest && <TestChip />}
										{r.bannerRejected && <BannerRejectedBadge />}
									</span>
								</td>
								<td className="text-muted-foreground max-w-36 truncate py-2 pr-3">
									{origin(r)}
								</td>
								<td className="max-w-40 py-2 pr-3">
									{r.affiliateCode ? (
										<span className="block min-w-0" title={r.affiliateCode}>
											<span className="block truncate">
												{r.affiliateName ?? r.affiliateCode}
											</span>
											{r.affiliateName && (
												<span className="text-muted-foreground block truncate font-mono text-xs">
													{r.affiliateCode}
												</span>
											)}
										</span>
									) : (
										<span className="text-muted-foreground">—</span>
									)}
								</td>
								<td className="text-muted-foreground py-2 pr-3">
									{r.matchedBy ? (MATCH_LABEL[r.matchedBy] ?? r.matchedBy) : "Não ligada"}
								</td>
								<td className="py-2 pr-3">
									<span className="flex flex-col gap-0.5">
										<span className="flex items-center gap-1.5">
											<span className="text-muted-foreground w-9 text-xs">Meta</span>
											<DeliveryStatus status={r.metaStatus} compact />
										</span>
										<span className="flex items-center gap-1.5">
											<span className="text-muted-foreground w-9 text-xs">GA4</span>
											<DeliveryStatus status={r.ga4Status} compact />
										</span>
									</span>
								</td>
								<td className="py-2 text-right">
									<button
										className="text-muted-foreground hover:text-foreground inline-flex h-9 items-center gap-1 rounded-md px-2 text-xs"
										onClick={e => {
											e.stopPropagation();
											show(r);
										}}
									>
										Detalhes <ChevronRightIcon className="size-3.5" />
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>

			<ul className="flex flex-col gap-2 md:hidden">
				{rows.map(r => (
					<li key={r.id}>
						<button
							onClick={() => show(r)}
							className="bg-card/40 flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left"
						>
							<span className="min-w-0">
								<span className="block truncate font-medium">
									{r.product ?? r.transactionId}
								</span>
								<span className="num text-muted-foreground block text-xs">
									{formatDateTime(r.date, timeZone)}
								</span>
								<span className="text-muted-foreground block truncate text-xs">
									{origin(r)}
								</span>
								{r.affiliateCode && (
									<span className="text-muted-foreground block truncate text-xs">
										Afiliado · {r.affiliateName ?? r.affiliateCode}
									</span>
								)}
							</span>
							<span className="flex shrink-0 flex-col items-end gap-1">
								<span className="num text-sm font-semibold">
									{formatMoney(r.value, r.currency)}
								</span>
								<PurchaseStatus status={r.status} />
								{r.isTest && <TestChip />}
								{r.bannerRejected && <BannerRejectedBadge />}
							</span>
						</button>
					</li>
				))}
			</ul>

			<PurchaseDetailDialog
				open={open}
				onOpenChange={setOpen}
				detail={detail}
				loading={loading}
				timeZone={timeZone}
				onReload={() => {
					if (detail) startLoading(async () => setDetail(await loadPurchaseDetail(detail.id)));
				}}
			/>
		</>
	);
}
