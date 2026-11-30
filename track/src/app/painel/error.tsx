"use client";

import { LoadError } from "@/components/load-error";

/** Falha numa página do painel: o menu e o resto do shell continuam. */
export default function PainelError({ retry }: { error: unknown; retry: () => void }) {
	return <LoadError retry={retry} />;
}
