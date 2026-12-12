import {
	Controller,
	ForbiddenException,
	Get,
	NotFoundException,
	Param,
	Post,
	Query,
	Req,
	UseGuards,
} from "@nestjs/common";
import { Raffle } from "@prisma/client";
import { AuthGuard, type RequestAuth } from "../auth/auth.guard";
import { createRateLimiter, enforce } from "../http/rate-limit";
import { maskedUser, normalize, participantAt, uniqueWinnerName, userIndex } from "../mock";
import { expireIfPastDue, planLimit } from "../plans";
import { PrismaService } from "../prisma/prisma.service";
import { clampParticipantCount, finalParticipants, PARTICIPANTS_STATE_KEY } from "./participants-simulation";

/** Quantos ganhadores recentes entram na checagem de "não repetir ganhador". */
export const RECENT_WINNERS = 20_000;

/** `mine`: o usuário logado é o ganhador. O id do ganhador nunca sai daqui (com ele, outro cliente leria os dados dele). */
export function toPublic(r: Raffle, entered: boolean, userId: string) {
	const nowMs = Date.now();
	const ended = r.endsAt.getTime() <= nowMs;
	return {
		ended,
		endsAt: r.endsAt.toISOString(),
		entered,
		id: r.id,
		mine: ended && !!r.winnerName && r.winnerUserId === userId,
		participants: clampParticipantCount(
			ended ? Math.max(finalParticipants(r.slot ?? r.seed), r.baseCount) : r.baseCount,
		),
		participantsSimulated: true,
		prize: r.prize,
		seed: r.seed,
		site: r.site,
		siteColor: r.siteColor,
		siteEmoji: r.siteEmoji,
		startsAt: r.createdAt.toISOString(),
		title: r.title,
		winnerName: ended ? r.winnerName : null,
		winnerUserId: null,
	};
}

let lock: Promise<unknown> = Promise.resolve();
const serialized = <T>(fn: () => Promise<T>) => {
	const run = lock.then(fn);
	lock = run.catch(() => null);
	return run;
};

/**
 * Nomes que o sorteio automático nunca pode usar: o nome mascarado de cada usuário cadastrado. Quem paga não é
 * sorteado sozinho — o ganhador automático vem só do pool fictício, e um usuário real só vira ganhador se o admin
 * o escolher (PATCH /admin/raffles/:id). Em cache por 60 s para não ler a tabela a cada chamada.
 */
let reserved: { at: number; names: Set<string> } | null = null;
export async function reservedNames(prisma: PrismaService) {
	if (reserved && Date.now() - reserved.at < 60_000) return reserved.names;
	const users = await prisma.user.findMany({ select: { id: true, name: true } });
	reserved = { at: Date.now(), names: new Set(users.map(u => maskedUser(u.name, u.id))) };
	return reserved.names;
}

/** Clientes que já compraram (ativos ou vencidos), em ordem estável de id. Cache curto: compra nova aparece em segundos. */
let buyerCache: { at: number; rows: { id: string; name: string }[] } | null = null;
async function buyers(prisma: PrismaService) {
	if (buyerCache && Date.now() - buyerCache.at < 10_000) return buyerCache.rows;
	const rows = await prisma.user.findMany({
		orderBy: { id: "asc" },
		select: { id: true, name: true },
		where: { role: { not: "ADMIN" }, status: { not: "PENDING" } },
	});
	buyerCache = { at: Date.now(), rows };
	return rows;
}

/** Todo sorteio encerrado ganha ganhador na hora (do pool de usuários, sem repetir os ganhadores recentes). */
export function ensureWinners(prisma: PrismaService) {
	return serialized(async () => {
		const pending = await prisma.raffle.findMany({
			select: { id: true, seed: true },
			where: { endsAt: { lte: new Date() }, winnerName: null },
		});
		if (!pending.length) return;
		const taken = await prisma.raffle.findMany({
			orderBy: { endsAt: "desc" },
			select: { winnerName: true },
			take: RECENT_WINNERS,
			where: { winnerName: { not: null } },
		});
		// usados = ganhadores recentes + nomes de usuários reais (que só o admin pode definir como ganhador)
		const used = new Set([...taken.map(t => t.winnerName as string), ...(await reservedNames(prisma))]);
		for (let i = 0; i < pending.length; i += 200) {
			await prisma.$transaction(
				pending.slice(i, i + 200).map(r => {
					const name = uniqueWinnerName(r.seed, used);
					used.add(name);
					return prisma.raffle.update({ data: { winnerName: name }, where: { id: r.id } });
				}),
			);
		}
	});
}

/** As rotas escrevem no banco (agenda e ganhadores) a cada chamada: só logado, com limite por usuário. */
const readLimiter = createRateLimiter({ max: 120, windowMs: 60 * 1000 });
const searchLimiter = createRateLimiter({ max: 30, windowMs: 60 * 1000 });

@UseGuards(AuthGuard)
@Controller("raffles")
export class RafflesController {
	constructor(private readonly prisma: PrismaService) {}

	/** Histórico desde o cadastro, limitado pelo plano. `since` pode restringir o período, nunca ampliá-lo. */
	private async scope(userId: string, since?: string) {
		enforce(readLimiter, userId);
		// A agenda e os ganhadores são gravados em segundo plano (RaffleScheduleWorker): a leitura só lê.
		const user = await this.prisma.user.findUnique({
			select: { createdAt: true, expiresAt: true, id: true, plan: true, status: true },
			where: { id: userId },
		});
		if (!user || (await expireIfPastDue(this.prisma, user)) !== "ACTIVE") return null;
		const published = await this.prisma.feedState.findUnique({ where: { key: PARTICIPANTS_STATE_KEY } });
		if (!published) return null;
		const now = new Date();
		const floor = user.createdAt.getTime();
		const requested = Date.parse(since ?? "");
		const from = new Date(Math.max(floor, Number.isFinite(requested) ? requested : floor));
		// cada plano vê uma fração fixa da agenda: Básico 500, Pro 2.000 e VIP 5.000 sorteios por dia
		const base = {
			bucket: { lt: planLimit(user.plan) },
			createdAt: { gte: from, lte: now },
			slot: { lte: published.position, not: null },
		};
		return { base, now, user };
	}

	/** Contagens de todo o histórico (só COUNT). Todos = em andamento + encerrados. */
	@Get("summary")
	async summary(@Req() req: { auth: RequestAuth }, @Query("since") since?: string) {
		const sc = await this.scope(req.auth.sub, since);
		if (!sc) return { ended: 0, open: 0, total: 0, won: 0 };
		const [open, ended, won] = await Promise.all([
			this.prisma.raffle.count({ where: { ...sc.base, endsAt: { gt: sc.now } } }),
			this.prisma.raffle.count({ where: { ...sc.base, endsAt: { lte: sc.now } } }),
			this.prisma.raffle.count({ where: { endsAt: { lte: sc.now }, winnerUserId: sc.user.id } }),
		]);
		return { ended, open, total: open + ended, won };
	}

	/**
	 * Lista paginada (`offset`/`limit`, no máximo 200 por chamada). `tab`: open (termina antes primeiro), ended
	 * (mais recentes primeiro), won (ganhos do usuário, qualquer dia) ou all (abertos e depois encerrados).
	 * Resposta: { items, total, nextOffset } — nextOffset é null no fim da lista.
	 */
	@Get()
	async list(
		@Req() req: { auth: RequestAuth },
		@Query("since") since?: string,
		@Query("tab") tab = "all",
		@Query("offset") offset = "0",
		@Query("limit") limit = "24",
	) {
		const empty = { items: [], nextOffset: null as number | null, total: 0 };
		const sc = await this.scope(req.auth.sub, since);
		if (!sc) return empty;
		const o = Math.max(0, Number(offset) || 0);
		const l = Math.min(200, Math.max(1, Number(limit) || 24));
		const open = { ...sc.base, endsAt: { gt: sc.now } };
		const ended = { ...sc.base, endsAt: { lte: sc.now } };
		const won = { endsAt: { lte: sc.now }, winnerUserId: sc.user.id };
		const page = (where: object, order: "asc" | "desc", skip: number, take: number) =>
			take > 0
				? this.prisma.raffle.findMany({
						orderBy: [{ endsAt: order }, { id: order }],
						skip,
						take,
						where,
					})
				: Promise.resolve([] as Raffle[]);

		let rows: Raffle[];
		let total: number;
		if (tab === "open") {
			[rows, total] = await Promise.all([
				page(open, "asc", o, l),
				this.prisma.raffle.count({ where: open }),
			]);
		} else if (tab === "ended") {
			[rows, total] = await Promise.all([
				page(ended, "desc", o, l),
				this.prisma.raffle.count({ where: ended }),
			]);
		} else if (tab === "won") {
			[rows, total] = await Promise.all([
				page(won, "desc", o, l),
				this.prisma.raffle.count({ where: won }),
			]);
		} else {
			const [nOpen, nEnded] = await Promise.all([
				this.prisma.raffle.count({ where: open }),
				this.prisma.raffle.count({ where: ended }),
			]);
			total = nOpen + nEnded;
			const fromOpen = Math.max(0, Math.min(l, nOpen - o));
			const [a, b] = await Promise.all([
				page(open, "asc", o, fromOpen),
				page(ended, "desc", Math.max(0, o - nOpen), l - fromOpen),
			]);
			rows = [...a, ...b];
		}
		const next = o + rows.length;
		return {
			items: rows.map(r => toPublic(r, true, sc.user.id)),
			nextOffset: next < total ? next : null,
			total,
		};
	}

	/**
	 * Todos os clientes que compraram aparecem na lista de todo sorteio (para um amigo achar o nome do outro na busca).
	 * Posição fixa por sorteio: a derivada de userIndex, empurrada para a próxima livre quando dois clientes colidem.
	 */
	private async layout(seed: number) {
		const users = await buyers(this.prisma);
		const byIndex = new Map<number, { id: string; name: string }>();
		for (const u of users) {
			let i = userIndex(seed, u.id);
			while (byIndex.has(i)) i++;
			byIndex.set(i, { id: u.id, name: maskedUser(u.name, u.id) });
		}
		return byIndex;
	}

	/** A lista de participantes é coisa de quem tem plano ativo. */
	private async activeUserId(userId: string) {
		enforce(readLimiter, userId);
		const user = await this.prisma.user.findUnique({
			select: { expiresAt: true, id: true, status: true },
			where: { id: userId },
		});
		if (!user || (await expireIfPastDue(this.prisma, user)) !== "ACTIVE")
			throw new ForbiddenException("Plano inativo");
		return user.id;
	}

	/** Posição e nome do usuário logado dentro da lista deste sorteio. */
	private meIn(layout: Map<number, { id: string; name: string }>, userId?: string) {
		if (!userId) return null;
		for (const [index, u] of layout) if (u.id === userId) return { index, name: u.name };
		return null;
	}

	@Get(":id/participants")
	async participants(
		@Req() req: { auth: RequestAuth },
		@Param("id") id: string,
		@Query("offset") offset = "0",
		@Query("limit") limit = "30",
	) {
		const userId = await this.activeUserId(req.auth.sub);
		const r = await this.prisma.raffle.findUnique({ where: { id } });
		if (!r) throw new NotFoundException();
		const o = Math.max(0, Number(offset) || 0);
		const l = Math.min(100, Math.max(1, Number(limit) || 30));
		const layout = await this.layout(r.seed);
		const me = this.meIn(layout, userId);
		const items = Array.from(
			{ length: l },
			(_, i) => layout.get(o + i)?.name ?? participantAt(r.seed, o + i),
		);
		return { items, me, nextOffset: o + l };
	}

	/** Busca por nome na lista do sorteio (primeiras 5.000 posições + a posição do usuário). */
	@Get(":id/participants/search")
	async search(@Req() req: { auth: RequestAuth }, @Param("id") id: string, @Query("q") q = "") {
		const userId = await this.activeUserId(req.auth.sub);
		enforce(searchLimiter, userId);
		const r = await this.prisma.raffle.findUnique({ where: { id } });
		if (!r) throw new NotFoundException();
		const needle = normalize(q.trim().slice(0, 60));
		if (needle.length < 2) return { results: [] };
		const layout = await this.layout(r.seed);
		const results: { index: number; name: string; me: boolean }[] = [];
		// clientes reais primeiro: o nome de quem comprou nunca pode ficar de fora da busca
		for (const [index, u] of layout) {
			if (results.length >= 15) break;
			if (normalize(u.name).includes(needle))
				results.push({ index, me: u.id === userId, name: u.name });
		}
		for (let i = 0; i < 5000 && results.length < 15; i++) {
			if (layout.has(i)) continue;
			const name = participantAt(r.seed, i);
			if (normalize(name).includes(needle)) results.push({ index: i, me: false, name });
		}
		return { results: results.sort((x, y) => x.index - y.index) };
	}

	/** "Buscando sorteios...": a agenda e os ganhadores já são mantidos em segundo plano (RaffleScheduleWorker);
	 * a rota fica por compatibilidade e não faz nada (a lista vem de GET /raffles). */
	@Post("discover")
	async discover(@Req() req: { auth: RequestAuth }) {
		enforce(readLimiter, req.auth.sub);
		return [];
	}
}
