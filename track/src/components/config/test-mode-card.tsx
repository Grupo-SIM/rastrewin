import { ExternalLinkIcon, FlaskConicalIcon, TriangleAlertIcon } from "lucide-react";
import { GlassCard } from "@/components/glass-card";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { testModeLinks } from "@/lib/config/test-mode";
import type { GeneralView } from "@/lib/config/types";
import { CopyButton } from "./copy-button";

/** Card "Modo teste" (aba Geral): links para ligar/desligar o modo teste nos sites autorizados. */
export function TestModeCard({ general }: { general: GeneralView }) {
	const { on, off } = testModeLinks(general.allowedOrigins);

	return (
		<GlassCard>
			<CardHeader>
				<CardTitle className="flex items-center gap-2 font-semibold">
					Modo teste
					<FlaskConicalIcon className="size-4" style={{ color: "var(--test)" }} aria-hidden />
				</CardTitle>
				<CardDescription>
					Para a equipe testar o site sem sujar os números nem enviar nada à Meta e ao GA4. Abra o
					link de ligar uma vez em cada navegador ou celular de teste: ele vale para todos os sites
					autorizados e fica ligado por 1 ano naquele aparelho.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{off === null ? (
					<p className="bg-amber/10 text-amber flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
						<TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
						Cadastre o endereço do seu site em “Sites autorizados” (abaixo) para ver os links.
					</p>
				) : (
					<div className="flex flex-col gap-2.5">
						{on.map((url, i) => (
							<LinkRow key={url} label={i === 0 ? "Ligar" : ""} url={url} />
						))}
						<LinkRow label="Desligar" url={off} />
					</div>
				)}
				<ul className="text-muted-foreground flex list-disc flex-col gap-1 pl-5 text-sm">
					<li>
						Com o modo ligado aparece a barra roxa <strong>“Modo teste · Sair”</strong> no rodapé
						das páginas; “Sair” também desliga.
					</li>
					<li>
						Nada vai para a Meta e o GA4 (nem a compra). Os testes aparecem em Eventos com a
						etiqueta <strong>TESTE</strong> e ficam fora dos números das outras abas.
					</li>
					<li>
						Para testar o fluxo de afiliado, acrescente o código ao link:{" "}
						<code className="text-foreground text-xs">…/?rw_teste=1&amp;aff=CODIGO</code>.
					</li>
					<li>
						Testou sem ligar o modo? Na jornada do visitante, “Marcar como teste” tira ele dos
						números.
					</li>
				</ul>
			</CardContent>
		</GlassCard>
	);
}

function LinkRow({ label, url }: { label: string; url: string }) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<span className="w-16 shrink-0 text-sm font-semibold">{label}</span>
			<code className="num bg-muted/40 min-w-0 flex-[1_1_16rem] overflow-x-auto rounded-lg border px-2.5 py-2 text-xs whitespace-nowrap">
				{url}
			</code>
			<CopyButton value={url} className="h-10" />
			<Button asChild variant="outline" size="sm" className="h-10">
				<a href={url} target="_blank" rel="noopener noreferrer">
					<ExternalLinkIcon />
					Abrir
				</a>
			</Button>
		</div>
	);
}
