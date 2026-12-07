"use server";

import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { KIND_META } from "@/components/config/kinds";
import { serviceDb } from "@/db";
import {
	ga4Accounts,
	metaAdAccounts,
	metaPixels,
	privacyErasures,
	privacyModeChanges,
	settings,
} from "@/db/schema";
import { testGa4, testMetaAdAccount, testMetaPixel, type TestResult } from "@/lib/config/connection-tests";
import type { ActionResult } from "@/lib/config/types";
import {
	ACCOUNT_KINDS,
	type AccountKind,
	accountSchema,
	fieldErrors,
	generalSchema,
	privacySchema,
	switchPrivacyModeSchema,
	webhookSecretSchema,
} from "@/lib/config/validation";
import { denyUnlessAdmin, requireSession } from "@/lib/dal";
import { requestRelayRetry } from "@/lib/health/relay";
import { withModeTexts } from "@/lib/privacy/consent-texts";
import { nextPolicyVersion, PRIVACY_MODE_LABEL, toPrivacyMode } from "@/lib/privacy/mode";
import { decryptSecret, encryptSecret, secretHint } from "@/lib/secrets";
import { invalidateRuntimeConfig } from "@/lib/tracking/runtime-config";

/*
 * Todo acesso que cifra segredo fica em try/catch → dbError(), que só registra o código do erro:
 * a mensagem de erro do Drizzle traz os parâmetros (o token digitado e a ENCRYPTION_KEY).
 *
 * Server Actions são endpoints públicos: TODA função aqui começa com denyUnlessAdmin() (só Administrador;
 * sem sessão → /login; o teste src/lib/admin-guard.test.ts confere)
 * e valida a entrada com Zod antes de tocar no banco (sempre como app_service).
 * Segredos nunca voltam ao navegador, exceto o token do webhook recém-gerado, exibido uma vez.
 */

const kindSchema = z.enum(ACCOUNT_KINDS);
const idSchema = z.uuid();

/** Mapa de cada tipo de conta → tabela e colunas. */
const REGISTRY = {
	ads: {
		encCol: metaAdAccounts.adsTokenEnc,
		externalCol: metaAdAccounts.adAccountId,
		keys: { enc: "adsTokenEnc", external: "adAccountId", hint: "adsTokenHint" },
		secretName: "token de acesso",
		table: metaAdAccounts,
		test: testMetaAdAccount,
	},
	ga4: {
		encCol: ga4Accounts.apiSecretEnc,
		externalCol: ga4Accounts.measurementId,
		keys: { enc: "apiSecretEnc", external: "measurementId", hint: "apiSecretHint" },
		secretName: "api_secret",
		table: ga4Accounts,
		test: testGa4,
	},
	pixel: {
		encCol: metaPixels.capiTokenEnc,
		externalCol: metaPixels.pixelId,
		keys: { enc: "capiTokenEnc", external: "pixelId", hint: "capiTokenHint" },
		secretName: "token da Conversions API",
		table: metaPixels,
		test: testMetaPixel,
	},
} as const;

type AnyAccountTable = typeof ga4Accounts | typeof metaPixels | typeof metaAdAccounts;

function pgCode(error: unknown): string | undefined {
	const e = error as { code?: string; cause?: { code?: string } };
	return e?.cause?.code ?? e?.code;
}

function dbError(error: unknown): ActionResult {
	const code = pgCode(error);
	if (code === "23505")
		return {
			error: "Já existe uma conta com esse ID.",
			fieldErrors: { externalId: "ID já cadastrado" },
			ok: false,
		};
	if (code === "23514") return { error: "Algum valor está em formato inválido.", ok: false };
	console.error("[config] erro no banco", code);
	return { error: "Não foi possível salvar. Tente de novo.", ok: false };
}

// ---------------------------------------------------------------- contas

export async function saveAccount(kind: AccountKind, input: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const k = kindSchema.parse(kind);
	const parsed = accountSchema(k).safeParse(input);
	if (!parsed.success) {
		return { error: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error), ok: false };
	}
	const { id, label, externalId, secret, active } = parsed.data;
	const reg = REGISTRY[k];
	const table = reg.table as AnyAccountTable;

	if (!id && !secret) {
		return { error: `Informe o ${reg.secretName}.`, fieldErrors: { secret: "Obrigatório" }, ok: false };
	}

	const values: Record<string, unknown> = { label, [reg.keys.external]: externalId, active };
	if (secret) {
		values[reg.keys.enc] = encryptSecret(secret);
		values[reg.keys.hint] = secretHint(secret);
	}
	// Mudou o ID ou o segredo? O resultado do último teste deixa de valer. Só o nome? Mantém.
	if (id) {
		const keep = (col: unknown) =>
			secret ? null : sql`CASE WHEN ${reg.externalCol} = ${externalId} THEN ${col} ELSE NULL END`;
		values.lastTestAt = keep(table.lastTestAt);
		values.lastTestStatus = keep(table.lastTestStatus);
		values.lastTestMessage = keep(table.lastTestMessage);
	}

	try {
		const db = serviceDb();
		if (id) {
			const updated = await db
				.update(table)
				.set(values as never)
				.where(eq(table.id, id))
				.returning({ id: table.id });
			if (!updated.length) return { error: "Conta não encontrada.", ok: false };
		} else {
			await db.insert(table).values(values as never);
		}
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return { message: id ? "Conta atualizada." : "Conta adicionada.", ok: true };
}

export async function deleteAccount(kind: AccountKind, id: string): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const k = kindSchema.parse(kind);
	const accountId = idSchema.parse(id);
	const table = REGISTRY[k].table as AnyAccountTable;
	await serviceDb().delete(table).where(eq(table.id, accountId));
	invalidateRuntimeConfig();
	refresh();
	return { message: "Conta removida.", ok: true };
}

export async function setAccountActive(
	kind: AccountKind,
	id: string,
	active: boolean,
): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const k = kindSchema.parse(kind);
	const accountId = idSchema.parse(id);
	const table = REGISTRY[k].table as AnyAccountTable;
	await serviceDb()
		.update(table)
		.set({ active: z.boolean().parse(active) } as never)
		.where(eq(table.id, accountId));
	invalidateRuntimeConfig();
	refresh();
	const texts = KIND_META[k].active;
	return { message: active ? texts.turnedOn : texts.turnedOff, ok: true };
}

export async function testAccount(kind: AccountKind, id: string): Promise<ActionResult<TestResult>> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const k = kindSchema.parse(kind);
	const accountId = idSchema.parse(id);
	const reg = REGISTRY[k];
	const table = reg.table as AnyAccountTable;
	const db = serviceDb();

	const [row] = await db
		.select({ externalId: reg.externalCol, secret: decryptSecret(reg.encCol) })
		.from(table)
		.where(eq(table.id, accountId));
	if (!row) return { error: "Conta não encontrada.", ok: false };

	const result = await reg.test(row.externalId, row.secret);
	await db
		.update(table)
		.set({
			lastTestAt: new Date(),
			lastTestMessage: result.message.slice(0, 500),
			lastTestStatus: result.status,
		} as never)
		.where(eq(table.id, accountId));
	invalidateRuntimeConfig();
	refresh();
	return { data: result, ok: true };
}

// ---------------------------------------------------------------- geral

export async function saveGeneral(input: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const parsed = generalSchema.safeParse(input);
	if (!parsed.success) {
		return { error: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error), ok: false };
	}
	const { currency, testEventCode, allowedOrigins, checkoutDomains, ga4Debug, timezone } = parsed.data;
	try {
		await serviceDb()
			.update(settings)
			.set({
				allowedOrigins,
				checkoutDomains,
				currency,
				ga4Debug,
				testEventCode: testEventCode || null,
				timezone,
			})
			.where(eq(settings.id, 1));
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return { message: "Configurações salvas.", ok: true };
}

/**
 * Privacidade (LGPD): versão do texto, link da política e textos do aviso do modo ligado (vazio = padrão).
 * O modo só muda por switchPrivacyMode. Versão trocada à mão também entra no histórico (a política mostra
 * a versão e desde quando ela vale).
 */
export async function savePrivacy(input: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const parsed = privacySchema.safeParse(input);
	if (!parsed.success) {
		return { error: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error), ok: false };
	}
	const { policyUrl, texts, version } = parsed.data;
	const session = await requireSession();
	try {
		await serviceDb().transaction(async tx => {
			const [current] = await tx
				.select({
					mode: settings.privacyMode,
					texts: settings.consentTexts,
					version: settings.consentVersion,
				})
				.from(settings)
				.where(eq(settings.id, 1))
				.for("update");
			const mode = toPrivacyMode(current?.mode);
			await tx
				.update(settings)
				.set({
					// Os textos do formulário são os do modo ligado: ficam guardados nele, sem mexer nos do outro
					// modo. Campo vazio ou igual ao padrão volta ao texto padrão do código.
					consentTexts: withModeTexts(current?.texts, mode, texts),
					consentVersion: version,
					privacyPolicyUrl: policyUrl || null,
				})
				.where(eq(settings.id, 1));
			if (current && current.version !== version) {
				await tx.insert(privacyModeChanges).values({
					changedByName: session.user.name,
					changedByUserId: session.user.id,
					mode,
					version,
				});
			}
		});
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return { message: "Privacidade salva. Os sites recebem em até 1 minuto.", ok: true };
}

/**
 * Troca o modo de privacidade (plano 0012). Numa transação só: o modo, a versão do texto (a maior já usada
 * + 1) e a linha do histórico com quem trocou. Os sites, a política e o cartão mudam em até 1 minuto.
 */
export async function switchPrivacyMode(input: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const parsed = switchPrivacyModeSchema.safeParse(input);
	if (!parsed.success) return { error: "Modo de privacidade inválido.", ok: false };
	const { to } = parsed.data;
	const session = await requireSession();
	let version = "";
	try {
		const result = await serviceDb().transaction(async tx => {
			const [current] = await tx
				.select({ mode: settings.privacyMode, version: settings.consentVersion })
				.from(settings)
				.where(eq(settings.id, 1))
				.for("update");
			if (!current) return "sem-configuracao" as const;
			if (toPrivacyMode(current.mode) === to) return "mesmo-modo" as const;
			const used = await tx.select({ version: privacyModeChanges.version }).from(privacyModeChanges);
			version = nextPolicyVersion(
				current.version,
				used.map(r => r.version),
			);
			await tx
				.update(settings)
				.set({ consentVersion: version, privacyMode: to })
				.where(eq(settings.id, 1));
			await tx.insert(privacyModeChanges).values({
				changedByName: session.user.name,
				changedByUserId: session.user.id,
				mode: to,
				version,
			});
			return "ok" as const;
		});
		if (result === "mesmo-modo") return { error: "Esse modo já está ligado.", ok: false };
		if (result === "sem-configuracao") return { error: "Configurações não encontradas.", ok: false };
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return {
		message: `${PRIVACY_MODE_LABEL[to]} ligado, versão ${version}. Os sites e a política mudam em até 1 minuto.`,
		ok: true,
	};
}

/**
 * Exclusão de titular: os client_ids do GA4 já foram apagados à mão no GA4. Apaga a lista (ela também
 * é dado da pessoa) e registra quando.
 */
export async function markErasureGaDone(id: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const parsed = z.number().int().positive().safeParse(id);
	if (!parsed.success) return { error: "Exclusão inválida.", ok: false };
	try {
		await serviceDb()
			.update(privacyErasures)
			.set({ gaClientIds: [], gaDoneAt: new Date() })
			.where(eq(privacyErasures.id, parsed.data));
	} catch (error) {
		return dbError(error);
	}
	refresh();
	return { message: "Marcado como concluído no GA4.", ok: true };
}

/** Gera um segredo novo para o webhook. Ele é devolvido UMA vez para ser copiado. */
export async function generateWebhookSecret(): Promise<ActionResult<{ secret: string }>> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const secret = randomBytes(36).toString("base64url");
	try {
		await serviceDb()
			.update(settings)
			.set({ webhookTokenEnc: encryptSecret(secret) as never, webhookTokenHint: secretHint(secret) })
			.where(eq(settings.id, 1));
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return { data: { secret }, message: "Segredo gerado.", ok: true };
}

/** Define um segredo que já existe na plataforma de venda. */
export async function setWebhookSecret(value: unknown): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	const parsed = webhookSecretSchema.safeParse(value);
	if (!parsed.success) {
		return {
			error: parsed.error.issues[0]?.message ?? "Segredo inválido.",
			fieldErrors: { secret: parsed.error.issues[0]?.message ?? "" },
			ok: false,
		};
	}
	try {
		await serviceDb()
			.update(settings)
			.set({
				webhookTokenEnc: encryptSecret(parsed.data) as never,
				webhookTokenHint: secretHint(parsed.data),
			})
			.where(eq(settings.id, 1));
	} catch (error) {
		return dbError(error);
	}
	invalidateRuntimeConfig();
	refresh();
	return { message: "Segredo do webhook salvo.", ok: true };
}

// ---------------------------------------------------------------- saúde

/** "Tentar de novo": o backend recoloca na fila as vendas em que desistiu, no próximo sinal (até 1 min). */
export async function retryBackendRelays(): Promise<ActionResult> {
	const denied = await denyUnlessAdmin();
	if (denied) return denied;
	requestRelayRetry();
	refresh();
	return {
		message: "Pedido enviado. O backend tenta de novo no próximo sinal (até 1 minuto).",
		ok: true,
	};
}
