"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { switchPrivacyMode } from "@/app/painel/config/actions";
import { GlassCard } from "@/components/glass-card";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PrivacyView } from "@/lib/config/types";
import { nextPolicyVersion, PRIVACY_MODE_LABEL, type PrivacyMode } from "@/lib/privacy/mode";
import { formatDateTime } from "@/lib/time";

const DOT: Record<PrivacyMode, string> = {
	consent: "var(--status-warning)",
	legitimate_interest: "var(--status-good)",
};

const WHAT: Record<PrivacyMode, string> = {
	consent:
		"O script mostra o aviso e só rastreia depois do aceite. A política publicada é a do modo com aviso.",
	legitimate_interest:
		"O script rastreia quem não recusou, sem mostrar aviso. A recusa fica no link “Preferências de cookies” do rodapé. A política publicada é a do modo sem aviso.",
};

const TARGET: Record<PrivacyMode, { button: string; short: string }> = {
	consent: { button: "Trocar para o modo com aviso", short: "modo com aviso" },
	legitimate_interest: { button: "Trocar para o modo sem aviso", short: "modo sem aviso" },
};

/**
 * Botão do modo de privacidade (plano 0012): mostra o modo ligado, troca com confirmação e lista as trocas.
 * A troca sobe a versão sozinha; sites, política e cartão mudam em até 1 minuto, sem deploy.
 */
export function PrivacyModeCard({ privacy, timeZone }: { privacy: PrivacyView; timeZone: string }) {
	const [pending, startTransition] = useTransition();
	const to: PrivacyMode = privacy.mode === "consent" ? "legitimate_interest" : "consent";
	const next = nextPolicyVersion(
		privacy.version,
		privacy.history.map(h => h.version),
	);
	const target = TARGET[to];
	const estimated = privacy.history.some(h => !h.changedByName);

	function confirm() {
		startTransition(async () => {
			const result = await switchPrivacyMode({ to });
			if (!result.ok) return void toast.error(result.error);
			toast.success(result.message);
		});
	}

	return (
		<GlassCard>
			<CardHeader>
				<CardTitle className="font-semibold">Modo de privacidade</CardTitle>
				<CardDescription>
					Troca, em até 1 minuto e sem deploy, o comportamento dos sites, a política publicada, a
					versão do texto e os textos do cartão. As duas políticas são as aprovadas pelo advogado.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border p-4">
					<div className="flex flex-col gap-1">
						<span className="text-muted-foreground text-xs">Ligado agora</span>
						<span className="inline-flex items-center gap-2 text-base font-semibold">
							<span
								aria-hidden
								className="inline-block size-2 rounded-full"
								style={{ background: DOT[privacy.mode] }}
							/>
							{PRIVACY_MODE_LABEL[privacy.mode]}
						</span>
						<span className="text-muted-foreground num text-xs">
							Versão {privacy.version}
							{privacy.since && ` · em vigor desde ${formatDateTime(privacy.since, timeZone)}`}
						</span>
					</div>
					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button variant="outline" className="h-11 w-full sm:w-auto" disabled={pending}>
								{pending && <LoaderCircleIcon className="animate-spin" />}
								{target.button}
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{target.button}?</AlertDialogTitle>
								<AlertDialogDescription asChild>
									<div className="flex flex-col gap-3 text-left text-sm">
										<p className="text-foreground">Em até 1 minuto:</p>
										<ul className="text-foreground grid list-disc gap-1.5 pl-5">
											{to === "consent" ? (
												<>
													<li>
														os sites voltam a mostrar o aviso e só rastreiam
														depois do aceite;
													</li>
													<li>
														<strong>
															todos os visitantes veem o aviso de novo
														</strong>
														, inclusive quem já tinha aceitado (a versão passa
														para {next});
													</li>
												</>
											) : (
												<>
													<li>
														os sites deixam de mostrar o aviso e passam a rastrear
														quem não recusou;
													</li>
													<li>
														quem já recusou continua sem rastreio; a recusa passa
														a ficar no link “Preferências de cookies” do rodapé (a
														versão passa para {next});
													</li>
												</>
											)}
											<li>
												a política publicada passa a ser a do {target.short} (versão{" "}
												{next}, com a data de hoje);
											</li>
											<li>o cartão passa a usar os textos do {target.short}.</li>
										</ul>
										<p>
											As visitas e os plays do painel vão{" "}
											{to === "consent" ? "cair" : "subir"} a partir de agora. Os
											números de antes e de depois da troca não são comparáveis.
										</p>
									</div>
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
								<AlertDialogAction className="h-11" onClick={confirm}>
									{target.button}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
				<p className="text-sm">{WHAT[privacy.mode]}</p>
				{privacy.history.length > 0 && (
					<div className="flex flex-col gap-2">
						<h3 className="text-sm font-medium">Histórico de trocas</h3>
						<ul className="grid gap-2 md:hidden">
							{privacy.history.map(h => (
								<li
									key={`${h.changedAt}-${h.version}`}
									className="grid gap-0.5 rounded-lg border px-3 py-2.5"
								>
									<span className="text-sm font-medium">{PRIVACY_MODE_LABEL[h.mode]}</span>
									<span className="num text-muted-foreground text-xs">
										Versão {h.version} · {formatDateTime(h.changedAt, timeZone)}
										{h.changedByName && ` · ${h.changedByName}`}
									</span>
								</li>
							))}
						</ul>
						<div className="hidden overflow-x-auto md:block">
							<table className="w-full text-sm">
								<thead>
									<tr className="text-muted-foreground border-b text-left text-xs">
										<th className="py-2 pr-3 font-medium">Data</th>
										<th className="py-2 pr-3 font-medium">Modo</th>
										<th className="py-2 pr-3 font-medium">Versão</th>
										<th className="py-2 font-medium">Quem trocou</th>
									</tr>
								</thead>
								<tbody>
									{privacy.history.map(h => (
										<tr
											key={`${h.changedAt}-${h.version}`}
											className="border-b last:border-0"
										>
											<td className="num text-muted-foreground py-2 pr-3 whitespace-nowrap">
												{formatDateTime(h.changedAt, timeZone)}
											</td>
											<td className="py-2 pr-3">{PRIVACY_MODE_LABEL[h.mode]}</td>
											<td className="num py-2 pr-3">{h.version}</td>
											<td className="text-muted-foreground py-2">
												{h.changedByName ?? "—"}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						{estimated && (
							<p className="text-muted-foreground text-xs">
								Linhas sem “quem trocou” são de antes deste histórico: a data foi estimada
								pelos registros do painel.
							</p>
						)}
					</div>
				)}
			</CardContent>
		</GlassCard>
	);
}
