"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DeleteClientModal } from "@/components/DeleteClientModal";
import { Dropdown } from "@/components/Dropdown";
import { Logo } from "@/components/Logo";
import { SiteIcon } from "@/components/SiteIcon";
import { TwoFactorModal } from "@/components/TwoFactorModal";
import { UserPicker } from "@/components/UserPicker";
import { api, fmtRemaining } from "@/lib/api";

interface AdminRaffle {
	id: string;
	title: string;
	prize: string;
	site: string;
	endsAt: string;
	winnerName: string | null;
	winnerUserId: string | null;
	_count: { entries: number };
	winnerUser: { id: string; name: string; phone: string } | null;
}
interface Paged<T> {
	items: T[];
	total: number;
}
type UsersPage = Paged<AdminUser> & {
	planCounts: Record<string, number>;
	paymentCounts: { all: number; paid: number; pending: number; expired: number };
	clientTotal: number;
	cityCounts: { city: string; count: number }[];
	winnerClients: number;
	winnerPrizes: number;
};
const PAGE = 50; // linhas por "carregar mais"

interface AdminUser {
	id: string;
	name: string;
	email: string;
	plan: string;
	phone: string;
	cpf: string;
	pix: string | null;
	city: string;
	/** null para quem só se cadastrou e não pagou */
	paidAt: string | null;
	createdAt: string;
	wins: { id: string; title: string; site: string; prize: string; endsAt: string }[];
	/** Só quem nunca pagou, não é admin nem ganhador de sorteio pode ser excluído (plano 0014). */
	canDelete: boolean;
	deleteBlock: "admin" | "paid" | "winner" | null;
}

const DELETE_BLOCK_HINT: Record<"admin" | "paid" | "winner", string> = {
	admin: "Conta admin",
	paid: "Já pagou: use a exclusão da LGPD",
	winner: "Ganhador de sorteio: tire-o do sorteio antes",
};

function TrashIcon() {
	return (
		<svg
			width="15"
			height="15"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
		>
			<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
		</svg>
	);
}

const PLAN_PRICE: Record<string, number> = { basico: 150, pro: 500, vip: 1000 };
const PLAN_NAME: Record<string, string> = { basico: "Básico", pro: "Pro", vip: "VIP" };
const fmtDate = (iso: string) =>
	new Date(iso).toLocaleString("pt-BR", {
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		month: "2-digit",
		year: "2-digit",
	});

// o admin não recebe a cor do site; deriva uma estável a partir do nome
const PALETTE = [
	"#ff5a36",
	"#7c3aed",
	"#16a34a",
	"#0ea5e9",
	"#e11d48",
	"#f59e0b",
	"#14b8a6",
	"#6366f1",
	"#84cc16",
	"#ec4899",
];
const siteColor = (name: string) =>
	PALETTE[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];

/** Baixa a lista de clientes filtrada como CSV (separador ;, compatível com Excel pt-BR). */
function downloadClientsCsv(clients: AdminUser[]) {
	// Nome, cidade e Pix vêm do cadastro público: uma célula que começa com = + - @ vira fórmula no Excel.
	// O apóstrofo na frente a mantém como texto.
	const esc = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
	const header = [
		"Nome",
		"E-mail",
		"Telefone",
		"Pix",
		"CPF",
		"Cidade",
		"Plano",
		"Valor",
		"Pago em",
		"Prêmios ganhos",
	];
	const rows = clients.map(u => [
		u.name,
		u.email,
		u.phone,
		u.pix ?? "",
		u.cpf,
		u.city,
		PLAN_NAME[u.plan] ?? u.plan,
		String(PLAN_PRICE[u.plan] ?? ""),
		u.paidAt ? fmtDate(u.paidAt) : "",
		String(u.wins.length),
	]);
	const csv = `﻿${[header, ...rows].map(r => r.map(esc).join(";")).join("\r\n")}`;
	const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `clientes-${new Date().toISOString().slice(0, 10)}.csv`;
	a.click();
	URL.revokeObjectURL(url);
}

function WhatsAppIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
			<path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23 4.54 0 8.23 3.69 8.23 8.23s-3.7 8.24-8.23 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.29Z" />
		</svg>
	);
}

/** Link wa.me com mensagem pronta. Telefone sem DDI é tratado como brasileiro (+55). */
function fillMessage(tpl: string, u: { name: string }, r: { title: string; prize: string; site: string }) {
	return tpl
		.replaceAll("{nome}", u.name.split(" ")[0])
		.replaceAll("{sorteio}", r.title)
		.replaceAll("{premio}", r.prize)
		.replaceAll("{site}", r.site);
}

function waLink(
	tpl: string,
	u: { name: string; phone: string },
	r: { title: string; prize: string; site: string },
) {
	let phone = u.phone.replace(/\D/g, "");
	if (phone.length <= 11) phone = `55${phone}`;
	return `https://wa.me/${phone}?text=${encodeURIComponent(fillMessage(tpl, u, r))}`;
}

export default function Admin() {
	const router = useRouter();
	const [raffles, setRaffles] = useState<AdminRaffle[]>([]);
	const order = useRef<string[]>([]); // posição das linhas fica fixa entre recargas (evita "pulos" ao editar)
	const [users, setUsers] = useState<AdminUser[]>([]);
	const [userTotal, setUserTotal] = useState(0);
	const [raffleTotal, setRaffleTotal] = useState(0);
	const [planCounts, setPlanCounts] = useState<Record<string, number>>({});
	const [paymentCounts, setPaymentCounts] = useState({ all: 0, expired: 0, paid: 0, pending: 0 });
	const [clientTotal, setClientTotal] = useState(0);
	const [paymentFilter, setPaymentFilter] = useState("all");
	const [cityCounts, setCityCounts] = useState<{ city: string; count: number }[]>([]);
	const [cityFilter, setCityFilter] = useState("all");
	const [winStats, setWinStats] = useState({ clients: 0, prizes: 0 });
	const [rLimit, setRLimit] = useState(PAGE);
	const [uLimit, setULimit] = useState(PAGE);
	const [dq, setDq] = useState("");
	const [titles, setTitles] = useState<Record<string, string>>({});
	const [tab, setTab] = useState<"raffles" | "clients">("raffles");
	const [waMsg, setWaMsg] = useState("");
	const [waDraft, setWaDraft] = useState("");
	const [waDefault, setWaDefault] = useState("");
	const [waOpen, setWaOpen] = useState(false);
	const [waSaved, setWaSaved] = useState(false);
	const [now, setNow] = useState(Date.now());
	const [q, setQ] = useState("");
	const [onlyWinners, setOnlyWinners] = useState(false);
	const [planFilter, setPlanFilter] = useState("all");
	const [openWins, setOpenWins] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [twoFaOpen, setTwoFaOpen] = useState(false);
	const [deleting, setDeleting] = useState<AdminUser | null>(null);
	const [notice, setNotice] = useState("");

	// busca com atraso para não consultar o servidor a cada tecla
	useEffect(() => {
		const t = setTimeout(() => setDq(q.trim()), 300);
		return () => clearTimeout(t);
	}, [q]);
	// mudar o filtro volta para a primeira página
	useEffect(() => {
		setRLimit(PAGE);
		setULimit(PAGE);
	}, [dq, planFilter, paymentFilter, cityFilter, onlyWinners]);

	const usersQuery = (limit: number) =>
		`q=${encodeURIComponent(dq)}&plan=${planFilter}&payment=${paymentFilter}&city=${encodeURIComponent(cityFilter)}&winners=${onlyWinners ? 1 : ""}&offset=0&limit=${limit}`;

	const load = useCallback(async () => {
		try {
			const [r, u] = await Promise.all([
				api<Paged<AdminRaffle>>(
					`/admin/raffles?q=${encodeURIComponent(dq)}&offset=0&limit=${rLimit}`,
					{ admin: true },
				),
				api<UsersPage>(`/admin/users?${usersQuery(uLimit)}`, { admin: true }),
			]);
			const known = new Set(order.current);
			const fresh = r.items.map(x => x.id).filter(id => !known.has(id));
			order.current = [...order.current.filter(id => r.items.some(x => x.id === id)), ...fresh];
			const byId = new Map(r.items.map(x => [x.id, x]));
			setRaffles(order.current.map(id => byId.get(id)!));
			setRaffleTotal(r.total);
			setUsers(u.items);
			setUserTotal(u.total);
			setPlanCounts(u.planCounts);
			setPaymentCounts(u.paymentCounts);
			setClientTotal(u.clientTotal);
			setCityCounts(u.cityCounts);
			setWinStats({ clients: u.winnerClients, prizes: u.winnerPrizes });
			setError("");
		} catch (e) {
			setError((e as Error).message);
		}
		// eslint-disable-next-line
	}, [dq, rLimit, uLimit, planFilter, paymentFilter, cityFilter, onlyWinners]);

	async function exportCsv() {
		try {
			const all = await api<UsersPage>(`/admin/users?${usersQuery(5000)}&export=1`, { admin: true });
			downloadClientsCsv(all.items);
		} catch (e) {
			setError((e as Error).message);
		}
	}

	useEffect(() => {
		api<{ text: string; defaultText: string }>("/admin/whatsapp-message", { admin: true })
			.then(m => {
				setWaMsg(m.text);
				setWaDraft(m.text);
				setWaDefault(m.defaultText);
			})
			.catch(() => {});
	}, []);

	async function saveMsg(text: string) {
		try {
			const m = await api<{ text: string }>("/admin/whatsapp-message", {
				admin: true,
				body: JSON.stringify({ text }),
				method: "PUT",
			});
			setWaMsg(m.text);
			setWaDraft(m.text);
			setWaSaved(true);
			setTimeout(() => setWaSaved(false), 2000);
		} catch (e) {
			setError((e as Error).message);
		}
	}

	useEffect(() => {
		if (!localStorage.getItem("userToken")) return void router.replace("/login");
		load();
		const t = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(t);
	}, [load, router]);

	async function act(path: string, method: string, body?: object) {
		try {
			await api(path, { admin: true, body: body ? JSON.stringify(body) : undefined, method });
			await load();
		} catch (e) {
			setError((e as Error).message);
		}
	}

	// seletor de ganhador: busca no servidor (até 50 por vez), sem baixar todos os clientes
	const searchUsers = async (term: string) =>
		(
			await api<{ id: string; name: string; email: string; plan: string }[]>(
				`/admin/users/options?q=${encodeURIComponent(term)}`,
				{ admin: true },
			)
		).map(u => ({ id: u.id, name: u.name, sub: `${u.email} · ${PLAN_NAME[u.plan] ?? u.plan}` }));
	const isEnded = (r: AdminRaffle) => new Date(r.endsAt).getTime() <= now;
	const filtered = raffles.filter(r => !isEnded(r));
	const clients = users;

	return (
		<div className="app admin-page">
			{twoFaOpen && <TwoFactorModal onClose={() => setTwoFaOpen(false)} />}
			{deleting && (
				<DeleteClientModal
					client={{
						createdAt: deleting.createdAt,
						email: deleting.email,
						id: deleting.id,
						name: deleting.name,
						planLabel: `${PLAN_NAME[deleting.plan] ?? deleting.plan} · R$ ${PLAN_PRICE[deleting.plan] ?? "?"}`,
					}}
					createdLabel={fmtDate(deleting.createdAt)}
					onBlocked={() => void load()}
					onClose={() => setDeleting(null)}
					onDeleted={() => {
						const gone = deleting;
						setDeleting(null);
						setUsers(list => list.filter(u => u.id !== gone.id));
						setUserTotal(n => Math.max(0, n - 1));
						setNotice(`Cadastro de ${gone.name} excluído`);
						setTimeout(() => setNotice(""), 4000);
						// contadores (abas e filtros) vêm do servidor
						void load();
					}}
				/>
			)}
			{notice && (
				<div className="anotice" role="status">
					<span aria-hidden>✓</span>
					{notice}
				</div>
			)}
			<div className="app-top">
				<nav className="nav">
					<a href="/dashboard">
						<Logo badge="ADMIN" />
					</a>
					<div className="admin-nav-acts">
						<button className="btn-outline" onClick={() => setTwoFaOpen(true)}>
							2FA
						</button>
						{/* em tela bem estreita fica só a seta (ver .nav-lbl no CSS) */}
						<a href="/dashboard" className="btn-outline" aria-label="Voltar ao Dashboard">
							<span>
								← <span className="nav-lbl">Dashboard</span>
							</span>
						</a>
					</div>
				</nav>
			</div>
			<main className="app-main admin-main">
				<div className="app-head admin-head">
					<h1 className="display">Admin</h1>
					<label className="search">
						<input
							placeholder={
								tab === "raffles"
									? "Filtrar por título ou site..."
									: "Filtrar por nome, e-mail, CPF, telefone ou Pix..."
							}
							value={q}
							onChange={e => setQ(e.target.value)}
						/>
						<span>{tab === "raffles" ? `${raffleTotal} sorteios` : `${userTotal} clientes`}</span>
					</label>
				</div>
				<div className="atabs">
					<button className={tab === "raffles" ? "on" : ""} onClick={() => setTab("raffles")}>
						Sorteios
					</button>
					<button className={tab === "clients" ? "on" : ""} onClick={() => setTab("clients")}>
						Clientes ({clientTotal})
					</button>
					{tab === "clients" && (
						<span className="atabs-sum">
							<Dropdown
								label="Filtrar por pagamento"
								value={paymentFilter}
								onChange={setPaymentFilter}
								width={300}
								options={[
									{ label: `Todos os pagamentos (${paymentCounts.all})`, value: "all" },
									{
										label: `Pagantes (${paymentCounts.paid})`,
										sub: "Pagou e está com o plano ativo",
										value: "paid",
									},
									{
										label: `Só cadastro, não pagou (${paymentCounts.pending})`,
										sub: "Preencheu o formulário e não pagou",
										value: "pending",
									},
									{
										label: `Expirados ou reembolsados (${paymentCounts.expired})`,
										sub: "Já pagou, mas está sem acesso",
										value: "expired",
									},
								]}
							/>
							<Dropdown
								label="Filtrar por plano"
								value={planFilter}
								onChange={setPlanFilter}
								width={190}
								options={[
									{
										label: `Todos os planos (${Object.values(planCounts).reduce((a, n) => a + n, 0)})`,
										value: "all",
									},
									...Object.entries(PLAN_NAME).map(([id, name]) => ({
										label: `${name} (${planCounts[id] ?? 0})`,
										value: id,
									})),
								]}
							/>
							<Dropdown
								label="Filtrar por localização"
								value={cityFilter}
								onChange={setCityFilter}
								width={220}
								options={[
									{
										label: `Todas as cidades (${cityCounts.reduce((a, c) => a + c.count, 0)})`,
										value: "all",
									},
									...cityCounts.map(c => ({
										label: `${c.city} (${c.count})`,
										value: c.city,
									})),
								]}
							/>
							<label className="win-filter">
								<input
									type="checkbox"
									checked={onlyWinners}
									onChange={e => setOnlyWinners(e.target.checked)}
								/>
								Só quem ganhou ({winStats.clients} clientes · {winStats.prizes} prêmios)
							</label>
							<button className="abtn o" style={{ marginLeft: 12 }} onClick={exportCsv}>
								Exportar CSV
							</button>
						</span>
					)}
				</div>
				{error && (
					<div className="err" style={{ marginBottom: 14 }}>
						{error}
					</div>
				)}
				{tab === "raffles" && (
					<div className="wa-card">
						<button className="wa-head" onClick={() => setWaOpen(!waOpen)} aria-expanded={waOpen}>
							<span className="wa-btn sm">
								<WhatsAppIcon />
							</span>
							<span className="wa-title">Mensagem do WhatsApp para o ganhador</span>
							<span className="wa-chev">{waOpen ? "▲" : "▼"}</span>
						</button>
						{waOpen && (
							<div className="wa-body">
								<textarea
									value={waDraft}
									onChange={e => setWaDraft(e.target.value)}
									rows={4}
									maxLength={1000}
									aria-label="Texto da mensagem"
								/>
								<div className="wa-vars">
									Variáveis:
									{["{nome}", "{sorteio}", "{premio}", "{site}"].map(v => (
										<button key={v} type="button" onClick={() => setWaDraft(d => d + v)}>
											{v}
										</button>
									))}
								</div>
								<div className="wa-prev">
									<b>Prévia:</b>{" "}
									{fillMessage(
										waDraft,
										{ name: "Maria Silva" },
										raffles[0] ?? {
											prize: "Prêmio exemplo",
											site: "Site",
											title: "Sorteio exemplo",
										},
									)}
								</div>
								<div className="acts">
									<button
										className="abtn"
										disabled={!waDraft.trim() || waDraft === waMsg}
										onClick={() => saveMsg(waDraft.trim())}
									>
										Salvar mensagem
									</button>
									<button
										className="abtn o"
										disabled={waDraft === waDefault}
										onClick={() => setWaDraft(waDefault)}
									>
										Usar padrão
									</button>
									{waSaved && (
										<span className="def" style={{ margin: 0 }}>
											Salvo!
										</span>
									)}
								</div>
							</div>
						)}
					</div>
				)}
				{tab === "clients" ? (
					<div className="atable">
						<div className="arow clients head">
							<span>NOME</span>
							<span>E-MAIL</span>
							<span>TELEFONE</span>
							<span>CIDADE</span>
							<span>PIX</span>
							<span>CPF</span>
							<span>PLANO</span>
							<span>GANHOS</span>
							<span />
						</div>
						{clients.map(u => (
							<div key={u.id} className="arow clients">
								<div>
									<div className="ttl">{u.name}</div>
									{/* quem só se cadastrou não tem data de pagamento */}
									<div className="sub">
										{u.paidAt
											? `Pago em ${fmtDate(u.paidAt)}`
											: `Cadastrado em ${fmtDate(u.createdAt)}`}
									</div>
								</div>
								<span className="cell" title={u.email}>
									{u.email}
								</span>
								<span className="cell">{u.phone}</span>
								<span className="cell" title={u.city}>
									{u.city || "—"}
								</span>
								<span className="cell" title={u.pix ?? ""}>
									{u.pix || "—"}
								</span>
								<span className="cell">{u.cpf}</span>
								<span className="pill blue" style={{ justifySelf: "start" }}>
									{PLAN_NAME[u.plan] ?? u.plan} · R$ {PLAN_PRICE[u.plan] ?? "?"}
								</span>
								{u.wins.length > 0 ? (
									<button
										className="pill green wins-btn"
										onClick={() => setOpenWins(openWins === u.id ? null : u.id)}
										aria-expanded={openWins === u.id}
									>
										{u.wins.length} {u.wins.length === 1 ? "prêmio" : "prêmios"}{" "}
										{openWins === u.id ? "▲" : "▼"}
									</button>
								) : (
									<span className="sub" style={{ margin: 0 }}>
										0
									</span>
								)}
								{u.canDelete ? (
									<button className="del-btn" onClick={() => setDeleting(u)}>
										<TrashIcon />
										<span className="d-only">Excluir</span>
										<span className="m-only">Excluir cadastro</span>
									</button>
								) : (
									<span
										className="del-dash d-only"
										title={u.deleteBlock ? DELETE_BLOCK_HINT[u.deleteBlock] : undefined}
									>
										—
									</span>
								)}
								{openWins === u.id && (
									<div className="wins-list">
										{u.wins.map(w => (
											<div key={w.id}>
												<b>{w.title}</b>
												<span>
													{w.site} · {fmtDate(w.endsAt)}
												</span>
											</div>
										))}
									</div>
								)}
							</div>
						))}
						{clients.length === 0 && (
							<div className="arow">
								<span className="sub">Nenhum cliente encontrado.</span>
							</div>
						)}
						{userTotal > clients.length && (
							<div className="arow" style={{ display: "flex", justifyContent: "center" }}>
								<button className="abtn o" onClick={() => setULimit(n => n + PAGE)}>
									Carregar mais ({clients.length} de {userTotal})
								</button>
							</div>
						)}
					</div>
				) : (
					<div className="atable">
						<div className="arow head">
							<span>SORTEIO</span>
							<span>SITE</span>
							<span>STATUS</span>
							<span>GANHADOR</span>
							<span>AÇÕES</span>
						</div>
						{filtered.map(r => {
							const ms = new Date(r.endsAt).getTime() - now;
							const ended = ms <= 0;
							return (
								<div key={r.id} className="arow">
									<div>
										<input
											className="draft title"
											value={titles[r.id] ?? r.title}
											onChange={e => setTitles({ ...titles, [r.id]: e.target.value })}
											onKeyDown={e => {
												if (e.key === "Enter") (e.target as HTMLInputElement).blur();
											}}
											onBlur={() => {
												const t = (titles[r.id] ?? r.title).trim();
												setTitles(({ [r.id]: _, ...rest }) => rest);
												if (t && t !== r.title)
													act(`/admin/raffles/${r.id}`, "PATCH", { title: t });
											}}
											aria-label="Nome do sorteio"
										/>
										<div className="sub">
											{r._count.entries > 0 ? `${r._count.entries} inscritos · ` : ""}
											clique no nome para editar
										</div>
									</div>
									<span className="site">
										<SiteIcon name={r.site} color={siteColor(r.site)} size={22} />
										{r.site}
									</span>
									<span
										className={`pill ${ended ? "orange" : "blue"}`}
										style={{ fontVariantNumeric: "tabular-nums", justifySelf: "start" }}
									>
										{ended ? "Encerrado" : fmtRemaining(ms)}
									</span>
									<div className="winner-cell">
										<UserPicker
											value={r.winnerUserId ?? ""}
											fallbackLabel={r.winnerName}
											options={
												r.winnerUser
													? [
															{
																id: r.winnerUser.id,
																name: r.winnerUser.name,
																sub: "",
															},
														]
													: []
											}
											loadOptions={searchUsers}
											onChange={(id, name) => {
												if (name)
													act(`/admin/raffles/${r.id}`, "PATCH", {
														winnerName: name,
														winnerUserId: id,
													});
											}}
										/>
										{(() => {
											const w = r.winnerUser;
											return w ? (
												<a
													className="wa-btn"
													href={waLink(waMsg, w, r)}
													target="_blank"
													rel="noopener noreferrer"
													title={`Enviar WhatsApp para ${w.name}`}
													aria-label={`Enviar WhatsApp para ${w.name}`}
												>
													<WhatsAppIcon />
												</a>
											) : null;
										})()}
										{r.winnerName && (
											<button
												className="wa-x"
												title="Remover ganhador"
												aria-label="Remover ganhador"
												onClick={() =>
													act(`/admin/raffles/${r.id}`, "PATCH", {
														winnerName: "",
														winnerUserId: "",
													})
												}
											>
												×
											</button>
										)}
									</div>
									<div className="acts">
										{process.env.NEXT_PUBLIC_ENABLE_TEST_TOOLS === "true" && (
											<button
												className="abtn t"
												onClick={() =>
													act(`/admin/raffles/${r.id}/end`, "POST", {
														inSeconds: 10,
													})
												}
											>
												Encerrar em 10s
											</button>
										)}
									</div>
								</div>
							);
						})}
						{raffleTotal > raffles.length && (
							<div className="arow" style={{ display: "flex", justifyContent: "center" }}>
								<button className="abtn o" onClick={() => setRLimit(n => n + PAGE)}>
									Carregar mais ({raffles.length} de {raffleTotal})
								</button>
							</div>
						)}
					</div>
				)}
			</main>
		</div>
	);
}
