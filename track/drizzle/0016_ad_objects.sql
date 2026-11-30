CREATE TABLE "meta_ad_objects" (
	"ad_account_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"level" text NOT NULL,
	"object_id" text PRIMARY KEY NOT NULL,
	CONSTRAINT "meta_ad_objects_level_check" CHECK ("meta_ad_objects"."level" in ('campaign', 'adset', 'ad')),
	CONSTRAINT "meta_ad_objects_id_format" CHECK ("meta_ad_objects"."object_id" ~ '^[0-9]{6,25}$')
);
--> statement-breakpoint
-- Aproveita o que já está no cache da Meta (anúncios com entrega e estrutura das contas), inclusive de conta
-- que hoje não responde. Antes da RLS da tabela nova; o dono lê o cache pela policy owner_maintenance (0005).
-- Cada jsonb é conferido pelo tipo: cache malformado é ignorado, nunca derruba a migration.
INSERT INTO "meta_ad_objects" ("object_id", "ad_account_id", "level")
SELECT DISTINCT ON (x.object_id) x.object_id, x.ad_account_id, x.level
FROM (
  SELECT c.ad_account_id, v.level, v.object_id
  FROM "meta_insights_cache" c
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(c.data -> 'rows') = 'array' THEN c.data -> 'rows' ELSE '[]'::jsonb END
  ) AS r(item)
  CROSS JOIN LATERAL (VALUES
    ('campaign', r.item ->> 'campaignId'),
    ('adset', r.item ->> 'adsetId'),
    ('ad', r.item ->> 'adId')
  ) AS v(level, object_id)
  UNION ALL
  SELECT c.ad_account_id, n.level, k.object_id
  FROM "meta_insights_cache" c
  CROSS JOIN LATERAL (VALUES
    ('campaign', c.data -> 'campaigns'),
    ('adset', c.data -> 'adsets'),
    ('ad', c.data -> 'ads')
  ) AS n(level, items)
  CROSS JOIN LATERAL jsonb_object_keys(
    CASE WHEN jsonb_typeof(n.items) = 'object' THEN n.items ELSE '{}'::jsonb END
  ) AS k(object_id)
) x
WHERE x.object_id ~ '^[0-9]{6,25}$'
ORDER BY x.object_id, x.ad_account_id
ON CONFLICT ("object_id") DO NOTHING;
--> statement-breakpoint
-- RLS ligada e forçada; app_service grava (a cada consulta à Meta), app_reader lê (filtro do painel).
SELECT app_private.secure_table('public.meta_ad_objects', true);
