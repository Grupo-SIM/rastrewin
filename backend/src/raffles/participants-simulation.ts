import { type Prisma, type Raffle } from "@prisma/client";
import { PLAN_IDS, PLANS } from "../plans";
import type { PrismaService } from "../prisma/prisma.service";
import population from "./simulation-population.json";

export const PARTICIPANTS_STATE_KEY = "participants-simulation-v1";
export const PARTICIPANTS_TICK_MS = 5_000;
const SLOTS_PER_DAY = 5_000;
// Meia-noite em Fortaleza = 03:00 UTC = posição 625 da agenda de 17,28 s.
const DAY_OFFSET_SLOTS = 625;
const MAX_DURATION_MS = 6 * 3600 * 1000;
const MIN_COUNT = population.minimumLiveCount;
const cohortSize = population.cohortsPerPlan;
export const SIMULATED_USERS = Object.values(population.usersByPlan).reduce((sum, n) => sum + n, 0);

function hash(value: number, salt: number) {
	let h = Math.imul(value ^ population.seed ^ Math.imul(salt, 0x9e3779b9), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

// Cache limitado: consultar anos de histórico não faz a memória crescer indefinidamente.
const days = new Map<number, Uint16Array>();
function dayCounts(day: number) {
	const cached = days.get(day);
	if (cached) return cached;
	const counts = new Uint16Array(SLOTS_PER_DAY);
	for (const [planIndex, plan] of PLAN_IDS.entries()) {
		const users = population.usersByPlan[plan];
		const quota = PLANS[plan].limit;
		for (let cohort = 0; cohort < cohortSize; cohort++) {
			const size = Math.floor(users / cohortSize) + (cohort < users % cohortSize ? 1 : 0);
			// Metade dos grupos prefere uma região da agenda; o restante se distribui por ela toda.
			const offset =
				hash(day, 100 * planIndex + cohort + 1) % (cohort < cohortSize / 2 ? 1000 : SLOTS_PER_DAY);
			for (let j = 0; j < quota; j++) counts[(offset + j) % SLOTS_PER_DAY] += size;
		}
	}
	if (days.size >= 7) days.delete(days.keys().next().value!);
	days.set(day, counts);
	return counts;
}

/** Cada perfil simulado participa de exatamente 500, 2.000 ou 5.000 posições por dia. */
export function finalParticipants(slot: number) {
	const day = Math.floor((slot - DAY_OFFSET_SLOTS) / SLOTS_PER_DAY);
	const index = slot - DAY_OFFSET_SLOTS - day * SLOTS_PER_DAY;
	// Multiplicador coprimo de 5.000: embaralha as posições sem perder nem repetir inscrições.
	let multiplier = 1 + (hash(day, 901) % 2499) * 2;
	if (multiplier % 5 === 0) multiplier += 2;
	return dayCounts(day)[(index * multiplier + (hash(day, 902) % SLOTS_PER_DAY)) % SLOTS_PER_DAY];
}

export function initialParticipants(slot: number) {
	return Math.floor(finalParticipants(slot) * (0.55 + (hash(slot, 903) % 2001) / 10_000));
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
			r.baseCount <= finalParticipants(r.slot!) &&
			!occupied.has(r.baseCount)
		) {
			counts.set(r.id, r.baseCount);
			occupied.add(r.baseCount);
		} else fresh.push(r);
	}
	for (const r of fresh) {
		const target = finalParticipants(r.slot!);
		const desired = desiredParticipants(r, now);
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
		let next = Math.min(desiredParticipants(r, now), before + population.maxIncreasePerTick * ticks);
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
			const since = previous?.updatedAt ?? new Date(now.getTime() - MAX_DURATION_MS);
			const rows = await tx.raffle.findMany({
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				select: { baseCount: true, createdAt: true, endsAt: true, id: true, slot: true },
				where: { createdAt: { lte: now }, endsAt: { gt: since }, slot: { not: null } },
			});
			const active = rows.filter(r => r.endsAt > now);
			const ticks = Math.max(1, Math.ceil((now.getTime() - since.getTime()) / PARTICIPANTS_TICK_MS));
			const counts = assignLiveCounts(active, now, previous?.position, ticks);
			for (const r of rows) {
				const count = r.endsAt <= now ? finalParticipants(r.slot!) : counts.get(r.id)!;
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
