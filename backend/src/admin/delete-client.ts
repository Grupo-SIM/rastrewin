import type { Prisma, User } from "@prisma/client";

/**
 * Exclusão de cadastro pelo admin (plano 0014): só quem NUNCA pagou.
 *
 * `simpayOrderId` é a prova de pagamento que nunca volta a nulo: um ex-cliente que se cadastra de novo volta a
 * PENDING com `paidAt` nulo (users.controller), mas continua com o último pedido pago.
 */
export type DeleteBlock = "admin" | "paid" | "winner";

export const neverPaidWhere = {
	paidAt: null,
	role: { not: "ADMIN" },
	simpayOrderId: null,
	status: "PENDING",
} satisfies Prisma.UserWhereInput;

export function deleteBlockOf(
	u: Pick<User, "paidAt" | "role" | "simpayOrderId" | "status">,
	isWinner: boolean,
): DeleteBlock | null {
	if (u.role === "ADMIN") return "admin";
	if (u.simpayOrderId || u.paidAt || u.status !== "PENDING") return "paid";
	if (isWinner) return "winner";
	return null;
}

export const DELETE_BLOCK_MESSAGE: Record<DeleteBlock, string> = {
	admin: "A conta admin não pode ser excluída.",
	paid: "Este cliente já pagou e não pode ser excluído por aqui. Para pagantes, use a exclusão da LGPD.",
	winner: "Este cadastro é ganhador de um sorteio. Tire-o do sorteio antes de excluir.",
};
