"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { Console, useRobotLines } from "@/components/Console";
import { Logo } from "@/components/Logo";
import { LogoStrip } from "@/components/LogoStrip";
import { PhoneVerifyModal } from "@/components/PhoneVerifyModal";
import { RaffleCard } from "@/components/RaffleCard";
import { Tabs } from "@/components/Tabs";
import { Toast, type ToastData } from "@/components/Toast";
import { api, clearSession, type Raffle, TOKEN_KEY, type User } from "@/lib/api";

type Tab = "all" | "open" | "ended" | "won";
interface Summary {
	open: number;
	ended: number;
	total: number;
	won: number;
}
interface Page {
	items: Raffle[];
	total: number;
	nextOffset: number | null;
}
const PAGE = 24; // sorteios por página
const REFRESH_MS = 5000; // contagens e página atual
const RESULTS_MS = 5000; // checagem de resultados novos (avisos)
const TOAST_GAP_MS = 4 * 1000; // intervalo mínimo entre dois avisos (só espaça rajadas; cada sorteio encerrado gera o seu)

export default function Dashboard() {
	const router = useRouter();
	const [user, setUser] = useState<User | null>(null);
	const [items, setItems] = useState<Raffle[]>([]); // só a página atual
	const [total, setTotal] = useState(0); // total de sorteios da aba atual
	const [summary, setSummary] = useState<Summary>({ ended: 0, open: 0, total: 0, won: 0 });
	const [loaded, setLoaded] = useState(false);
	const [error, setError] = useState(false);
	const [offset, setOffset] = useState(0);
	const [now, setNow] = useState(Date.now());
	const [tab, setTab] = useState<Tab>("all");
	const [toasts, setToasts] = useState<ToastData[]>([]);
	const [queue, setQueue] = useState<ToastData[]>([]);
	const lastToast = useRef(0);
	const [pwOpen, setPwOpen] = useState(false);
	// o modal de verificação abre a cada entrada na página, pode ser fechado e volta 1h depois de fechado
	const [verifyOpen, setVerifyOpen] = useState(true);
	useEffect(() => {
		if (verifyOpen) return;
		const t = setTimeout(() => setVerifyOpen(true), 60 * 60 * 1000);
		return () => clearTimeout(t);
	}, [verifyOpen]);
	const notified = useRef<Set<string> | null>(null);
	const lines = useRobotLines();

	// A plataforma abre até 5.000 sorteios por dia: nada de baixar a lista inteira. Tudo é paginado e só o que está
	// na tela é atualizado (contagens + página atual), pausando com a aba escondida.
	const tabRef = useRef<Tab>("all");
	const offsetRef = useRef(0);
	const request = useRef(0);
	const busy = useRef(false);
	const authed = useRef(false);

	const midnightIso = () => {
		const d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();
	};
	const listUrl = (tab: Tab, offset: number, limit: number) =>
		`/raffles?tab=${tab}&offset=${offset}&limit=${limit}`;

	const refresh = useCallback(async () => {
		if (!authed.current || busy.current) return;
		busy.current = true;
		const tab = tabRef.current;
		const id = ++request.current;
		try {
			const [sum, page] = await Promise.all([
				api<Summary>("/raffles/summary"),
				api<Page>(listUrl(tab, offsetRef.current, PAGE)),
			]);
			if (request.current !== id) return; // trocou de aba ou página no meio da chamada
			setSummary(sum);
			// Sorteios em andamento podem encerrar enquanto o usuário está na última página.
			const lastOffset = Math.max(0, Math.floor((page.total - 1) / PAGE) * PAGE);
			if (offsetRef.current > lastOffset) {
				setOffset(lastOffset);
				return;
			}
			setItems(page.items);
			setTotal(page.total);
			setLoaded(true);
			setError(false);
		} catch {
			if (request.current === id) setError(true);
		} finally {
			if (request.current === id) busy.current = false;
		}
	}, []);

	useEffect(() => {
		if (!localStorage.getItem(TOKEN_KEY)) return void router.replace("/login");
		authed.current = true;
		api<User>("/users/me")
			.then(setUser)
			.catch(() => {
				// Sessão vencida ou derrubada (senha trocada): volta para o login.
				clearSession();
				router.replace("/login");
			});
		refresh();
		const onScreen = () => document.visibilityState === "visible";
		const poll = setInterval(() => onScreen() && refresh(), REFRESH_MS);
		const userPoll = setInterval(
			() =>
				onScreen() &&
				api<User>("/users/me")
					.then(setUser)
					.catch(() => {}),
			20000,
		);
		const tick = setInterval(() => setNow(Date.now()), 1000);
		const onVisible = () => onScreen() && refresh();
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			clearInterval(poll);
			clearInterval(userPoll);
			clearInterval(tick);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [router, refresh]);

	// trocar de aba ou página invalida chamadas anteriores e busca a página atual
	useEffect(() => {
		tabRef.current = tab;
		offsetRef.current = offset;
		window.scrollTo(0, 0);
		request.current++;
		setItems([]);
		setTotal(0);
		setLoaded(false);
		setError(false);
		busy.current = false;
		refresh();
	}, [tab, offset, refresh]);

	// avisos de resultado: a cada 5 s olha os 8 encerrados mais recentes; todo sorteio que acabou ganha o seu aviso
	useEffect(() => {
		if (user?.status !== "ACTIVE") return;
		const check = async () => {
			if (document.visibilityState !== "visible") return;
			try {
				const page = await api<Page>(`/raffles?since=${midnightIso()}&tab=ended&offset=0&limit=8`);
				const done = page.items.filter(r => r.winnerName);
				if (notified.current === null) {
					notified.current = new Set(done.map(r => r.id)); // não avisa o que já estava encerrado ao abrir
					return;
				}
				const fresh = done.filter(r => !notified.current!.has(r.id));
				if (!fresh.length) return;
				fresh.forEach(r => notified.current!.add(r.id));
				// entram numa fila: os do próprio usuário vão na frente e a fila guarda no máximo 8 avisos
				setQueue(q => {
					const add = fresh.map((r): ToastData => ({
						color: r.siteColor,
						id: r.id,
						me: r.mine,
						prize: r.title,
						site: r.site,
						winner: r.winnerName ?? "",
					}));
					const all = [...q, ...add];
					return [...all.filter(x => x.me), ...all.filter(x => !x.me)].slice(0, 8);
				});
			} catch {
				/* idem */
			}
		};
		check();
		const t = setInterval(check, RESULTS_MS);
		return () => clearInterval(t);
	}, [user?.id, user?.status]);

	// libera um aviso por vez, com pelo menos 4 s entre eles; no máximo 2 na tela no celular (3 no desktop)
	useEffect(() => {
		if (!queue.length) return;
		const mobile = window.matchMedia("(max-width: 860px)").matches;
		if (toasts.length >= (mobile ? 2 : 3)) return; // volta a rodar quando um aviso some
		const wait = Math.max(0, lastToast.current + TOAST_GAP_MS - Date.now());
		const t = setTimeout(() => {
			lastToast.current = Date.now();
			setToasts(x => [...x, queue[0]]);
			setQueue(q => q.slice(1));
		}, wait);
		return () => clearTimeout(t);
	}, [queue, toasts]);
	if (!user) return null;

	if (user.status === "EXPIRED") {
		return (
			<div
				className="app"
				style={{
					display: "grid",
					gap: 12,
					minHeight: "100vh",
					padding: 24,
					placeItems: "center",
					textAlign: "center",
				}}
			>
				<Logo />
				<h1 className="display" style={{ fontSize: 28 }}>
					Sua assinatura venceu
				</h1>
				<p style={{ color: "var(--mut)", maxWidth: 420 }}>
					Renove para continuar participando dos sorteios. Seu histórico e inscrições continuam
					salvos.
				</p>
				{user.checkoutUrl && (
					<a
						href={user.checkoutUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="btn-rainbow"
						style={{ marginTop: 8, textDecoration: "none" }}
					>
						Renovar assinatura
					</a>
				)}
			</div>
		);
	}

	if (user.status !== "ACTIVE") {
		return (
			<div
				className="app"
				style={{
					display: "grid",
					gap: 12,
					minHeight: "100vh",
					padding: 24,
					placeItems: "center",
					textAlign: "center",
				}}
			>
				<Logo />
				<h1 className="display" style={{ fontSize: 28 }}>
					Aguardando confirmação do pagamento
				</h1>
				<p style={{ color: "var(--mut)", maxWidth: 420 }}>
					Assim que o pagamento for aprovado, seu plano é liberado automaticamente e esta página
					atualiza sozinha.
				</p>
			</div>
		);
	}

	const countOf = (k: Tab) =>
		({ all: summary.total, ended: summary.ended, open: summary.open, won: summary.won })[k];
	const stats = [
		{ bg: "#fff", c: "var(--ink)", l: "sorteios desde seu cadastro", v: summary.total },
		{ bg: "var(--blue-bg)", c: "var(--ink)", l: "em andamento", v: summary.open },
		{ bg: "var(--line)", c: "var(--ink)", l: "encerrados", v: summary.ended },
		{ bg: "var(--green-bg)", c: "var(--green-fg)", l: "prêmios ganhos", v: summary.won },
	];
	const first = user.name.split(" ")[0];
	const lastLine = lines[lines.length - 1]?.s ?? "";

	return (
		<div className="app">
			{!user.phoneVerified && (
				<PhoneVerifyModal
					open={verifyOpen}
					onClose={() => setVerifyOpen(false)}
					onVerified={() => setUser(u => (u ? { ...u, phoneVerified: true } : u))}
				/>
			)}
			{pwOpen && <ChangePasswordModal onClose={() => setPwOpen(false)} />}
			<div className="app-top">
				<nav className="nav">
					<a href="/dashboard">
						<Logo />
					</a>
					<div className="app-status">
						<span className="pill green">
							<i className="dot green" />
							IA em execução
						</span>
						<span className="txt">{lastLine}</span>
					</div>
					<div className="app-user">
						<span className="hi">
							Olá, {first} · plano {user.plan}
						</span>
						{user.role === "ADMIN" && (
							<a href="/admin" className="lnk">
								Admin
							</a>
						)}
						<button
							className="lnk"
							onClick={() => setPwOpen(true)}
							style={{ background: "none", border: 0, cursor: "pointer" }}
						>
							Alterar senha
						</button>
						<button
							className="btn-outline"
							onClick={() => {
								clearSession();
								router.push("/");
							}}
						>
							Sair
						</button>
					</div>
				</nav>
			</div>
			<main className="app-main">
				<div className="app-head">
					<div>
						<span className="hello" style={{ display: "none" }}>
							Olá, {first} · plano {user.plan}
						</span>
						<h1 className="display">
							Seus <span className="accent">sorteios</span>
						</h1>
					</div>
					<div className="stat-row">
						{stats.map(s => (
							<div key={s.l} className="stat" style={{ background: s.bg }}>
								<b style={{ color: s.c }}>{s.v}</b>
								<span>{s.l}</span>
							</div>
						))}
					</div>
				</div>

				<div className="toolbar">
					<Tabs
						value={tab}
						onChange={value => {
							setTab(value);
							setOffset(0);
						}}
						items={(["all", "open", "ended", "won"] as Tab[]).map(k => ({
							count: countOf(k),
							key: k,
							label: { all: "Todos", ended: "Encerrados", open: "Em andamento", won: "Ganhei" }[
								k
							],
						}))}
					/>
					<LogoStrip />
				</div>

				{error && (
					<div className="history-message" role="alert">
						<p>Não foi possível carregar seus sorteios.</p>
						<button className="btn-outline" onClick={refresh}>
							Tentar de novo
						</button>
					</div>
				)}
				{!loaded && !error && (
					<p className="history-message" role="status">
						Carregando sorteios...
					</p>
				)}
				{loaded && total === 0 && (
					<div className={tab === "won" ? "won-empty" : "history-message"}>
						<b>
							{tab === "won"
								? "Você ainda não ganhou nenhum sorteio"
								: tab === "open"
									? "Nenhum sorteio em andamento"
									: tab === "ended"
										? "Nenhum sorteio encerrado ainda"
										: "Suas inscrições aparecerão aqui"}
						</b>
					</div>
				)}

				<div className={`raffles ${tab === "won" ? "compact" : ""}`}>
					{items.map(r => (
						<RaffleCard key={r.id} r={r} now={now} />
					))}
				</div>
				{loaded && total > 0 && (
					<nav className="history-pagination" aria-label="Páginas dos seus sorteios">
						<p>
							{(offset + 1).toLocaleString("pt-BR")}–
							{Math.min(offset + items.length, total).toLocaleString("pt-BR")} de{" "}
							{total.toLocaleString("pt-BR")} sorteios
						</p>
						<div>
							<button
								className="btn-outline"
								disabled={offset === 0}
								onClick={() => setOffset(0)}
							>
								Primeira
							</button>
							<button
								className="btn-outline"
								disabled={offset === 0}
								onClick={() => setOffset(Math.max(0, offset - PAGE))}
							>
								Anterior
							</button>
							<button
								className="btn-outline"
								disabled={offset + PAGE >= total}
								onClick={() => setOffset(offset + PAGE)}
							>
								Próxima
							</button>
							<button
								className="btn-outline"
								disabled={offset + PAGE >= total}
								onClick={() => setOffset(Math.floor((total - 1) / PAGE) * PAGE)}
							>
								Última
							</button>
						</div>
					</nav>
				)}
			</main>
			<div className="toasts">
				{toasts.map(t => (
					<Toast key={t.id} t={t} onClose={() => setToasts(x => x.filter(y => y.id !== t.id))} />
				))}
			</div>
			<Console lines={lines} />
		</div>
	);
}
