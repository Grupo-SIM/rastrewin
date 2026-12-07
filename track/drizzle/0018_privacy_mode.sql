-- Plano 0011: modo de privacidade (aviso de consentimento ou legítimo interesse) e a base legal por visitante.
-- Padrão 'consent' = comportamento de antes. Nenhuma linha existente muda.
ALTER TABLE "settings" ADD COLUMN "privacy_mode" text DEFAULT 'consent' NOT NULL;--> statement-breakpoint
ALTER TABLE "visitors" ADD COLUMN "marketing_basis" text;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_privacy_mode_check" CHECK ("settings"."privacy_mode" in ('consent', 'legitimate_interest'));--> statement-breakpoint
ALTER TABLE "visitors" ADD CONSTRAINT "visitors_marketing_basis_check" CHECK ("visitors"."marketing_basis" is null or "visitors"."marketing_basis" in ('consent', 'legitimate_interest'));--> statement-breakpoint
-- Colunas novas em tabelas existentes: secure_table de novo refaz os GRANTs por coluna do app_reader
-- (sem isso o painel não lê as colunas novas — incidente da 0007).
SELECT app_private.secure_table('public.settings', true);
--> statement-breakpoint
SELECT app_private.secure_table('public.visitors', true);
