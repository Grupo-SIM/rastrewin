-- Plano 0012: histórico das trocas do modo de privacidade (cada linha = uma versão do texto e o modo dela).
CREATE TABLE "privacy_mode_changes" (
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_name" text,
	"changed_by_user_id" text,
	"id" bigserial PRIMARY KEY NOT NULL,
	"mode" text NOT NULL,
	"version" text NOT NULL,
	CONSTRAINT "privacy_mode_changes_mode_check" CHECK ("privacy_mode_changes"."mode" in ('consent', 'legitimate_interest'))
);
--> statement-breakpoint
CREATE INDEX "privacy_mode_changes_changed_at_idx" ON "privacy_mode_changes" USING btree ("changed_at");
--> statement-breakpoint
-- Histórico inicial, antes da RLS da tabela nova (o dono lê pela policy owner_maintenance da 0005).
-- Versões anteriores à atual: antes do plano 0012 a troca de modo exigia versão nova e o modo sem aviso só
-- existiu na versão atual, então as anteriores são do modo com aviso; a data é a da primeira escolha
-- registrada com cada uma.
INSERT INTO "privacy_mode_changes" ("mode", "version", "changed_at")
SELECT 'consent', r.version, min(r.created_at)
FROM "consent_records" r
JOIN "settings" s ON s.id = 1
WHERE r.version <> s.consent_version
GROUP BY r.version;
--> statement-breakpoint
-- A versão atual, datada pela última gravação das configurações (a troca de modo mais recente).
INSERT INTO "privacy_mode_changes" ("mode", "version", "changed_at")
SELECT s.privacy_mode, s.consent_version, s.updated_at FROM "settings" s WHERE s.id = 1;
--> statement-breakpoint
-- Textos do cartão por modo (plano 0012): o que estava salvo era do modo ligado, e passa a ficar guardado nele.
UPDATE "settings"
SET "consent_texts" = jsonb_build_object("privacy_mode", "consent_texts")
WHERE jsonb_typeof("consent_texts") = 'object' AND "consent_texts" <> '{}'::jsonb;
--> statement-breakpoint
UPDATE "settings" SET "consent_texts" = NULL WHERE "consent_texts" = '{}'::jsonb OR jsonb_typeof("consent_texts") <> 'object';
--> statement-breakpoint
SELECT app_private.secure_table('public.privacy_mode_changes', true);
