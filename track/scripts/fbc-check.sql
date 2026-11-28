-- =============================================================================
-- Diagnóstico do alerta da Meta "fbclid modificado no parâmetro fbc" — SÓ LEITURA.
--
-- Quando usar: o Gerenciador de Eventos (Conjuntos de dados > Diagnóstico) mostra o alerta e
-- ele cresce (ex.: mais de 20% dos cadastros) ou passa a pegar muitas compras. Em 28/11/2026
-- ele atingia 7% dos cadastros e foi considerado de baixo impacto (sem investigação).
--
-- O que faz: para cada evento enviado à Meta desde a data abaixo, compara o fbclid dentro do
-- fbc enviado com o fbclid da URL de entrada do visitante (visitors.landing_url) e classifica:
-- igual, só maiúsculas trocadas, cortado, outro clique, visitante com vários fbc. Depois lista
-- até 40 exemplos (só tamanho e começo/fim do fbclid, sem dado pessoal).
-- Obs.: landing_url é a PRIMEIRA entrada; quem clicou de novo num anúncio depois aparece como
-- "outro clique" sem ser erro.
--
-- Rode como DONO do banco, por exemplo:
--   psql "<url-de-conexão>" -f track/scripts/fbc-check.sql
-- ou abra o arquivo num cliente de banco e execute o script inteiro (são 2 resultados).
-- Ajuste a data '2026-11-21' (2 lugares) para o período que quiser olhar.
-- Tudo roda numa transação READ ONLY desfeita no final.
-- =============================================================================
\set ON_ERROR_STOP on
\pset footer off
begin transaction read only;

with ev as (
  select e.id, e.event_name, e.created_at, e.trck_user_id,
         e.payload_meta->'data'->0->'user_data'->>'fbc' as fbc
  from events_log e
  where e.created_at >= '2026-11-21' and e.payload_meta is not null
), x as (
  select ev.*,
         substring(ev.fbc from '^fb\.\d\.\d+\.(.+)$')              as fbc_clid,
         substring(v.landing_url from '[?&]fbclid=([^&#]+)')        as land_clid,
         (select count(distinct e2.payload_meta->'data'->0->'user_data'->>'fbc')
            from events_log e2
           where e2.trck_user_id = ev.trck_user_id and e2.created_at >= '2026-11-21'
             and e2.payload_meta->'data'->0->'user_data'->>'fbc' is not null) as fbcs_do_visitante
  from ev left join visitors v on v.trck_user_id = ev.trck_user_id
  where ev.fbc is not null
)
-- 1) Resumo por tipo de evento
select event_name,
       count(*)                                                                        as com_fbc,
       count(*) filter (where land_clid is not null and fbc_clid = land_clid)          as igual_url,
       count(*) filter (where land_clid is not null and fbc_clid <> land_clid
                          and lower(fbc_clid) = lower(land_clid))                      as so_maiusculas,
       count(*) filter (where land_clid is not null and fbc_clid <> land_clid
                          and land_clid like fbc_clid || '%')                          as cortado,
       count(*) filter (where land_clid is not null and fbc_clid <> land_clid
                          and lower(fbc_clid) <> lower(land_clid)
                          and land_clid not like fbc_clid || '%')                      as outro_clique,
       count(*) filter (where land_clid is null)                                       as url_sem_fbclid,
       count(*) filter (where fbc_clid like '%\_aem\_%')                               as com_aem,
       count(*) filter (where fbcs_do_visitante > 1)                                   as visitante_com_varios_fbc
from x group by event_name order by com_fbc desc;

-- 2) Exemplos das divergências (só tamanhos e começo/fim do fbclid, sem dado pessoal)
with ev as (
  select e.event_name, e.created_at, e.trck_user_id,
         e.payload_meta->'data'->0->'user_data'->>'fbc' as fbc
  from events_log e
  where e.created_at >= '2026-11-21' and e.payload_meta is not null
)
select ev.created_at at time zone 'America/Sao_Paulo' as quando, ev.event_name, ev.trck_user_id,
       length(substring(ev.fbc from '^fb\.\d\.\d+\.(.+)$'))                     as tam_fbc_clid,
       length(substring(v.landing_url from '[?&]fbclid=([^&#]+)'))              as tam_url_clid,
       left(substring(ev.fbc from '^fb\.\d\.\d+\.(.+)$'), 12)
         || '…' || right(substring(ev.fbc from '^fb\.\d\.\d+\.(.+)$'), 12)      as fbc_clid,
       left(substring(v.landing_url from '[?&]fbclid=([^&#]+)'), 12)
         || '…' || right(substring(v.landing_url from '[?&]fbclid=([^&#]+)'), 12) as url_clid
from ev join visitors v on v.trck_user_id = ev.trck_user_id
where ev.fbc is not null
  and substring(v.landing_url from '[?&]fbclid=([^&#]+)') is not null
  and substring(ev.fbc from '^fb\.\d\.\d+\.(.+)$') <> substring(v.landing_url from '[?&]fbclid=([^&#]+)')
order by ev.created_at desc
limit 40;

rollback;
