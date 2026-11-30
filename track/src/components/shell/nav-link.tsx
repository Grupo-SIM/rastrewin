"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ComponentProps, Suspense } from "react";
import { carryFilters } from "@/lib/dashboard/carry-filters";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string; keepFilters?: boolean };

/**
 * Link do menu. Com `keepFilters`, leva a conta e o período da página atual (carryFilters).
 * O Suspense é obrigatório: o menu faz parte do shell estático, e ler a URL fora dele derruba o build.
 * Até a URL chegar (e no HTML estático) vale o link simples.
 */
export function NavLink({ keepFilters = false, ...props }: Props) {
	const plain = <Link {...props} />;
	if (!keepFilters) return plain;
	return (
		<Suspense fallback={plain}>
			<FilteredLink {...props} />
		</Suspense>
	);
}

function FilteredLink(props: Omit<Props, "keepFilters">) {
	return <Link {...props} href={carryFilters(props.href, useSearchParams())} />;
}
