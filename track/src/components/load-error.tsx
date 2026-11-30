"use client";

import { TriangleAlertIcon } from "lucide-react";
import { GlassCard } from "@/components/glass-card";
import { Button } from "@/components/ui/button";

/** Falha ao carregar uma página (error.tsx). Não mostra o erro: em produção o Next só manda o digest. */
export function LoadError({ retry }: { retry: () => void }) {
	return (
		<GlassCard role="alert" className="items-center px-6 py-12 text-center">
			<span className="bg-amber/12 text-amber ring-amber/25 grid size-12 place-items-center rounded-xl ring-1">
				<TriangleAlertIcon className="size-5" aria-hidden />
			</span>
			<div className="max-w-md">
				<h2 className="text-base font-semibold">Não foi possível carregar esta página</h2>
				<p className="text-muted-foreground mt-1 text-sm">
					Foi uma falha ao buscar os dados. Os eventos e as vendas não são afetados. Tente de novo;
					se continuar, avise um administrador.
				</p>
			</div>
			<Button className="h-11" onClick={() => retry()}>
				Tentar de novo
			</Button>
		</GlassCard>
	);
}
