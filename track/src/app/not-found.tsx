import { CircleHelpIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
	return (
		<main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-4">
			<EmptyState
				icon={CircleHelpIcon}
				title="Página não encontrada"
				description="Este endereço não existe no painel."
			>
				<Button asChild variant="outline" className="h-11">
					<Link href="/painel">Ir para a Visão geral</Link>
				</Button>
			</EmptyState>
		</main>
	);
}
