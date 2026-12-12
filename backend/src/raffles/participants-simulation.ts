import { type Prisma, type Raffle } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import population from "./simulation-population.json";

export const PARTICIPANTS_STATE_KEY = `participants-simulation-v${population.version}`;
const PREVIOUS_STATE_KEY = "participants-simulation-v1";
export const PARTICIPANTS_TICK_MS = 5_000;
const MAX_DURATION_MS = 6 * 3600 * 1000;
export const MINIMUM_PARTICIPANTS = population.minimumLiveCount;
export const MAXIMUM_PARTICIPANTS = population.maximumCount;
const MAX_LIVE_COUNT = MAXIMUM_PARTICIPANTS - 1;
const MIN_COUNT = MINIMUM_PARTICIPANTS;
const totalWeight = population.countBands.reduce((sum, band) => sum + band.weight, 0);

export function clampParticipantCount(value: number) {
	return Math.min(MAXIMUM_PARTICIPANTS, Math.max(MIN_COUNT, Math.floor(value)));
}

function hash(value: number, salt: number) {
	let h = Math.imul(value ^ population.seed ^ Math.imul(salt, 0x9e3779b9), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

/** Faixas independentes dos limites diários dos planos; cada posição tem um perfil reproduzível. */
export function initialParticipants(slot: number) {
	let choice = hash(slot, 901) % totalWeight;
	for (const band of population.countBands) {
		if (choice < band.weight) return band.min + (hash(slot, 902) % (band.max - band.min + 1));
		choice -= band.weight;
	}
	throw new Error("Faixas de participantes inválidas");
}

export function finalParticipants(slot: number) {
	const gain =
		population.growth.min + (hash(slot, 903) % (population.growth.max - population.growth.min + 1));
	return clampParticipantCount(initialParticipants(slot) + gain);
}

export function desiredParticipants(r: Pick<Raffle, "slot" | "createdAt" | "endsAt">, now: Date) {
	const slot = r.slot!;
	const target = finalParticipants(slot);
	const duration = Math.max(1, r.endsAt.getTime() - r.createdAt.getTime());
	const progress = Math.max(0, Math.min(1, (now.getTime() - r.createdAt.getTime()) / duration));
	// 15% do aumento no primeiro quarto, 50% no meio e 35% no último quarto.
	const growth =
		progress < 0.25
			? progress * 0.6
			: progress < 0.75
				? 0.15 + (progress - 0.25)
				: 0.65 + (progress - 0.75) * 1.4;
	const initial = initialParticipants(slot);
	return initial + Math.floor((target - initial) * growth);
}

type LiveRaffle = Pick<Raffle, "id" | "slot" | "baseCount" | "createdAt" | "endsAt">;

/** Reserva os totais de TODOS os sorteios ativos, inclusive os que não estão na página do cliente. */
export function assignLiveCounts(rows: LiveRaffle[], now: Date, previousSlot?: number, ticks = 1) {
	const occupied = new Set<number>();
	const counts = new Map<string, number>();
	const fresh: LiveRaffle[] = [];
	for (const r of rows) {
		if (
			previousSlot !== undefined &&
			r.slot! <= previousSlot &&
			r.baseCount >= MIN_COUNT &&
			r.baseCount <= MAX_LIVE_COUNT &&
			!occupied.has(r.baseCount)
		) {
			counts.set(r.id, r.baseCount);
			occupied.add(r.baseCount);
		} else fresh.push(r);
	}
	for (const r of fresh) {
		const target = MAX_LIVE_COUNT;
		const desired = Math.min(target, desiredParticipants(r, now));
		let value = desired;
		while (value >= MIN_COUNT && occupied.has(value)) value--;
		if (value < MIN_COUNT) {
			value = desired + 1;
			while (value <= target && occupied.has(value)) value++;
		}
		if (value > target) throw new Error("Sem posição livre para a contagem simulada");
		counts.set(r.id, value);
		occupied.add(value);
	}
	// Ordem varia por rodada, de forma reproduzível. Um contador só ocupa um número já liberado.
	const round = Math.floor(now.getTime() / PARTICIPANTS_TICK_MS);
	for (const r of [...rows].sort((a, b) => hash(a.slot!, round) - hash(b.slot!, round))) {
		const before = counts.get(r.id)!;
		const desired = desiredParticipants(r, now);
		const earlier = desiredParticipants(r, new Date(now.getTime() - ticks * PARTICIPANTS_TICK_MS));
		// Conserva o crescimento mesmo para contagens herdadas da configuração anterior.
		let next = Math.min(
			MAX_LIVE_COUNT,
			Math.max(desired, before + Math.max(0, desired - earlier)),
			before + population.maxIncreasePerTick * ticks,
		);
		while (next > before && occupied.has(next)) next--;
		if (next <= before) continue;
		occupied.delete(before);
		occupied.add(next);
		counts.set(r.id, next);
	}
	return counts;
}

/** O worker mantém a simulação enquanto a aplicação roda; nenhuma pessoa ou compra fictícia é criada. */
export async function updateSimulatedParticipants(prisma: PrismaService, now = new Date()) {
	await prisma.$transaction(
		async (tx: Prisma.TransactionClient) => {
			// Duas réplicas do backend compartilham a mesma reserva e nunca publicam contagens parciais.
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(726466)`;
			const previous = await tx.feedState.findUnique({ where: { key: PARTICIPANTS_STATE_KEY } });
			if (previous && now <= previous.updatedAt) return;
			const legacy = previous
				? null
				: await tx.feedState.findUnique({ where: { key: PREVIOUS_STATE_KEY } });
			const since = previous?.updatedAt ?? new Date(now.getTime() - MAX_DURATION_MS);
			const rows = await tx.raffle.findMany({
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				select: { baseCount: true, createdAt: true, endsAt: true, id: true, slot: true },
				where: { createdAt: { lte: now }, endsAt: { gt: since }, slot: { not: null } },
			});
			const active = rows.filter(r => r.endsAt > now);
			const ticks = Math.max(1, Math.ceil((now.getTime() - since.getTime()) / PARTICIPANTS_TICK_MS));
			const counts = assignLiveCounts(active, now, previous?.position ?? legacy?.position, ticks);
			for (const r of rows) {
				const count =
					r.endsAt <= now
						? clampParticipantCount(Math.max(finalParticipants(r.slot!), r.baseCount))
						: counts.get(r.id)!;
				if (count !== r.baseCount)
					await tx.raffle.update({ data: { baseCount: count }, where: { id: r.id } });
			}
			const position = rows.reduce((max, r) => Math.max(max, r.slot!), previous?.position ?? 0);
			await tx.feedState.upsert({
				create: { key: PARTICIPANTS_STATE_KEY, position, updatedAt: now },
				update: { position, updatedAt: now },
				where: { key: PARTICIPANTS_STATE_KEY },
			});
		},
		{ timeout: 30_000 },
	);
}
