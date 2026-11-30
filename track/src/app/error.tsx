"use client";

import { LoadError } from "@/components/load-error";

/** Falha no próprio shell (ex.: banco fora do ar): sem o menu, que também depende da sessão. */
export default function RootError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-4">
			<LoadError retry={retry} />
		</main>
	);
}
