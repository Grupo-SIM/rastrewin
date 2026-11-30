"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

/** Só aceita voltar para rotas internas do painel (evita open redirect). */
function safeNext(value: string | null) {
	return value && /^\/painel(\/[\w\-/]*)?$/.test(value) ? value : "/painel";
}

function loginError({ status, code }: { status: number; code?: string }): string {
	if (status === 0) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
	if (status === 429) return "Muitas tentativas. Aguarde um minuto e tente de novo.";
	if (status >= 500) return "O servidor não respondeu agora. Tente de novo em instantes.";
	// Conta desativada só chega depois da senha certa (o Better Auth confere a senha antes).
	if (code === "BANNED_USER") return "Conta desativada. Fale com o administrador.";
	return "Email ou senha incorretos.";
}

export function LoginForm() {
	const params = useSearchParams();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setPending(true);
		const form = new FormData(event.currentTarget);
		// Sem rede, o cliente rejeita em vez de devolver o erro (sem o catch, o botão ficava carregando).
		const { error } = await authClient.signIn
			.email({
				email: String(form.get("email") ?? ""),
				password: String(form.get("password") ?? ""),
			})
			.catch(() => ({ error: { code: undefined, status: 0 } }));
		if (error) {
			setPending(false);
			setError(loginError(error));
			return;
		}
		// Navegação completa, não router.replace: o logo desta tela pré-carrega /painel ainda sem sessão,
		// e o roteador reaproveitava esse redirecionamento para o login (era preciso clicar duas vezes).
		// O botão segue em "carregando" até o painel abrir.
		window.location.replace(safeNext(params.get("next")));
	}

	return (
		<form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
			<div className="flex flex-col gap-2">
				<Label htmlFor="email">Email</Label>
				<Input id="email" name="email" type="email" autoComplete="email" required className="h-11" />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password">Senha</Label>
				<Input
					id="password"
					name="password"
					type="password"
					autoComplete="current-password"
					required
					className="h-11"
				/>
			</div>
			{error && (
				<p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
					{error}
				</p>
			)}
			<Button type="submit" className="h-11 text-sm" disabled={pending}>
				{pending && <LoaderCircleIcon className="animate-spin" />}
				Entrar
			</Button>
		</form>
	);
}
