"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export interface DeletableClient {
	id: string;
	name: string;
	email: string;
	createdAt: string;
	planLabel: string;
}

/** Texto do erro da API (`409 {"message": "..."}`); sem mensagem legível, um texto genérico. */
function apiMessage(e: unknown) {
	const raw = (e as Error).message ?? "";
	const json = raw.slice(raw.indexOf(" ") + 1);
	try {
		const msg = (JSON.parse(json) as { message?: unknown }).message;
		if (typeof msg === "string" && msg) return msg;
	} catch {}
	return "Não foi possível excluir agora. Tente de novo.";
}

/**
 * Confirmação da exclusão de um cadastro que nunca pagou (plano 0014). Só libera o botão quando o e-mail
 * digitado é o do cadastro; o servidor confere de novo e recusa se o cadastro pagou nesse meio-tempo.
 */
export function DeleteClientModal({
	client,
	createdLabel,
	onBlocked,
	onClose,
	onDeleted,
}: {
	client: DeletableClient;
	createdLabel: string;
	/** O servidor recusou de vez (já pagou, virou ganhador, já excluído): a lista precisa ser relida. */
	onBlocked: () => void;
	onClose: () => void;
	onDeleted: () => void;
}) {
	const [typed, setTyped] = useState("");
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState("");
	const [blocked, setBlocked] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const matches = typed.trim().toLowerCase() === client.email.trim().toLowerCase();

	useEffect(() => {
		input.current?.focus();
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	async function confirm(e: React.FormEvent) {
		e.preventDefault();
		if (!matches || busy || blocked) return;
		setBusy(true);
		setErr("");
		try {
			await api(`/admin/users/${encodeURIComponent(client.id)}/delete`, {
				admin: true,
				body: JSON.stringify({ confirmEmail: typed.trim() }),
				method: "POST",
			});
			onDeleted();
		} catch (e) {
			setErr(apiMessage(e));
			setBusy(false);
			// 404/409: não adianta tentar de novo; 400 (e-mail) e falha de rede, sim
			if (/^(404|409) /.test((e as Error).message ?? "")) {
				setBlocked(true);
				onBlocked();
			}
		}
	}

	return (
		<div className="dmodal-scrim" onClick={onClose}>
			<form
				className="dmodal"
				role="dialog"
				aria-modal="true"
				aria-labelledby="dmodal-title"
				onClick={e => e.stopPropagation()}
				onSubmit={confirm}
			>
				<h2 id="dmodal-title">Excluir cadastro?</h2>
				<p className="dmodal-lead">Essa ação não pode ser desfeita.</p>
				<div className="dmodal-who">
					<div className="n">{client.name}</div>
					<div className="e">{client.email}</div>
					<div className="d">
						Cadastrado em {createdLabel} · nunca pagou · {client.planLabel}
					</div>
				</div>
				<ul className="dmodal-list">
					<li>O cadastro some da lista e do banco, com nome, CPF, telefone e Pix.</li>
					<li>O painel de rastreamento (funil, eventos, vendas) não muda.</li>
					<li>A pessoa pode se cadastrar de novo com o mesmo e-mail.</li>
				</ul>
				<div className="dmodal-warn">
					<span aria-hidden>⚠</span>
					<span>
						<b>Se for um lead real:</b> se ele pagar depois um Pix que já tinha gerado, o
						pagamento não libera acesso, porque o cadastro não existe mais.
					</span>
				</div>
				<label htmlFor="dmodal-email">Digite o e-mail do cadastro para confirmar</label>
				<input
					id="dmodal-email"
					ref={input}
					className="dmodal-input"
					type="email"
					autoComplete="off"
					spellCheck={false}
					value={typed}
					onChange={e => setTyped(e.target.value)}
				/>
				{err && <div className="err">{err}</div>}
				<div className="dmodal-acts">
					<button type="button" className="abtn o" onClick={onClose}>
						{blocked ? "Fechar" : "Cancelar"}
					</button>
					{!blocked && (
						<button type="submit" className="abtn red" disabled={!matches || busy}>
							{busy ? "Excluindo…" : "Excluir cadastro"}
						</button>
					)}
				</div>
			</form>
		</div>
	);
}
