# CLAUDE.md — Rastrewin (tracking server-side)

@AGENTS.md

## Como trabalhamos

- O usuário orienta em **português**. Responder e escrever UI/comentários em pt-BR.
- Construção **em fases**. No fim de cada fase: build/lint/typecheck ok → **commit** → **parar e esperar aprovação**.
- Plano aprovado: `~/.claude/plans/pasted-content-id-5b95-voc-iterative-wand.md`.
- **Versões:** sempre a mais recente de cada lib/API. Conferir a doc oficial antes de integrar.
    - Next.js: ler o guia em `node_modules/next/dist/docs/` antes de usar uma API (ver AGENTS.md).
    - API com versão na URL fica numa **constante única**:
        - Meta Graph/Marketing API → `src/lib/meta/version.ts` (`META_GRAPH_VERSION`, hoje `v26.0`)
        - GA4 Measurement Protocol → `src/lib/ga4/endpoints.ts`

## Status das fases

| Fase | Conteúdo                                                                | Status |
| ---- | ----------------------------------------------------------------------- | ------ |
| 1    | Fundação, design system, shell, Docker, CI                              | ✅     |
| 2    | Banco (Drizzle), papéis + RLS, pgcrypto, login (Better Auth)            | ✅     |
| 3    | Configurações pelo painel (contas, segredos mascarados, testar conexão) | ✅     |
| 4    | Captura: `/t.js`, `/api/identify`, `/api/event`, Meta CAPI              | ✅     |
| 5    | Webhook SimIntPay + GA4 Measurement Protocol                            | ✅     |
| 6    | Dashboard (visão geral, eventos, faturamento, geo)                      | ✅     |
| 7    | Campanhas (Meta Ads insights, cache, ROAS/CPA)                          | ✅     |
| 8    | Retenção (agendada pelo app), auditoria de segurança, go-live           | ✅     |

## Stack

- Next.js 16.4 (App Router, Turbopack, React 19.3, **Cache Components ligado**, React Compiler) — `output: "standalone"`.
    - Com Cache Components, leitura de cookies/headers/sessão/banco por request fica atrás de `<Suspense>`.
    - Middleware no Next 16 chama-se `proxy.ts`.
- Tailwind v4 + shadcn/ui (estilo `radix-nova`, primitivos **Radix**). `cn` vem do pacote `cn` (oficial do shadcn).
- Postgres 18 **oficial** (`postgres:18`, sem imagem própria nem pg_cron). `pgcrypto` vem incluído e é criado pela migration `0001`.
- Deploy: GitHub Actions (`.github/workflows/cd.yml` na raiz do monorepo) publica `ghcr.io/<owner>/rastrewin_track` (push na `main`, mensal e `workflow_dispatch`). O deploy em si é feito pelo usuário.

## Design system (`src/app/globals.css`)

- Cores em **HSL** nas variáveis de `:root` (claro) e `.dark` (escuro, **padrão**). Mudar paleta só ali.
    - Primária verde-neon: escuro `142 76% 58%`, claro `142 70% 26%`. Accents `--cyan` e `--amber` (classes `text-cyan`, `bg-amber/10`...).
    - `--radius: 0.625rem`. Fundo: gradiente radial + ruído SVG (`body::before/::after`).
- Fontes: Manrope (`font-sans`) e JetBrains Mono (`font-mono`). Números tabulares no body; use a classe `.num` em valores/KPIs.
- Componentes do painel: `GlassCard` (card translúcido com blur), `KpiCard`, `PageHeader`, `EmptyState`. Classe `.glass` para superfícies fora de Card.
- **Mobile-first**: sidebar só em `lg+`; no celular, topbar + barra inferior (`MobileNav`) com "Mais". Alvos de toque ≥ 44px.
- Navegação: editar `src/components/shell/nav-items.ts`.
- Gráficos: Recharts. Mapa: react-simple-maps. Ler a skill `dataviz` antes de criar gráficos.

## Segurança (regras fixas)

- Env do **app**: `DATABASE_URL` (idealmente `app_login`; qualquer usuário que assuma `app_service`/`app_reader` funciona), `ENCRYPTION_KEY`, `BETTER_AUTH_SECRET`, `APP_URL`.
  `MIGRATION_DATABASE_URL` (dono do banco) e `POSTGRES_*` são só da migração/compose — **nunca** vão para o container do app.
  **Nunca** `NEXT_PUBLIC_` com algo sensível. `.env` nunca é commitado. Env é lido de forma preguiçosa (`env()` em `src/lib/env.ts`) — o build roda sem env.
- Credenciais Meta/GA4/webhook ficam no banco, **cifradas com pgcrypto** (`src/lib/secrets.ts`: `encryptSecret`/`decryptSecret`/`secretHint`), em colunas `*_enc`.
- **Papéis do Postgres** (migration `drizzle/0001_security.sql`):
    - `app_login` — o app conecta com ele; NOINHERIT, sem privilégio próprio. Cada pool abre a conexão já no papel (`options: -c role=...`); não use `SET ROLE` em `pool.on("connect")` (corrida; removido no pg 9).
    - `app_service` — escrita. Use `serviceDb()` (`src/db/index.ts`) SÓ em código de servidor (API, server actions, auth).
    - `app_reader` — leitura do painel. RLS só libera linhas se `app.user_id` tiver sessão NÃO expirada (`app_private.has_valid_session()`), e não lê colunas `*_enc` nem tabelas de login.
- **RLS em todas as tabelas** (ligada e FORÇADA). Tabela nova → na migration: `SELECT app_private.secure_table('public.x', true);` e rode `bun run test:rls` (falha se alguma tabela ficar sem RLS).
- **Leitura no painel SEMPRE via `readAsUser()`** (`src/lib/dal.ts`): valida a sessão no servidor e consulta como `app_reader`.
  O `proxy.ts` e o `<SessionGate>` do layout são só UX: com Cache Components, o texto **estático** de uma página pode ir no HTML pré-renderizado. Nunca coloque dado sensível em parte estática.
- Em código que roda no render, chame `headers()`/`cookies()` ANTES de `getAuth()`/`serviceDb()` (senão o build tenta ler o env).
- Cadastro público **desligado** (Better Auth `disableSignUp`); usuários só via `create-admin`. Login com rate limit (5 tentativas/min).
- Endpoints públicos: validação Zod + limite de corpo + rate limit + CORS restrito. Webhook do SimIntPay: assinatura HMAC-SHA256 do corpo em `x-simintpay-signature` (comparação em tempo constante).
- **Erros e logs:** a mensagem de erro do Drizzle traz os PARÂMETROS da query (inclui a `ENCRYPTION_KEY`, tokens e PII). Logue/grave erros SÓ com `safeErrorMessage()` (`src/lib/errors.ts`); rota pública que grava fica em try/catch com ele (o `security:check` confere); escrita que cifra segredo fica em try/catch → `dbError()`. Rede de segurança: `installLogRedaction()` no `instrumentation.ts` troca os segredos do env por `[REDACTED]` no stdout/stderr.
- Modelo de ameaça, riscos aceitos e checklist de produção: [SECURITY.md](SECURITY.md).

## Configurações (Fase 3)

- Tela: `src/app/painel/config/` (page + `actions.ts`); componentes em `src/components/config/`.
- Leitura: `getConfigView()` (`src/lib/config/queries.ts`) via `readAsUser` — só colunas não secretas + pista (`••••abcd`).
- Escrita: Server Actions em `actions.ts`. **Toda action chama `requireSession()` e valida com Zod** (`src/lib/config/validation.ts`), escreve com `serviceDb()` e termina com `refresh()`.
- Segredo em branco na edição = manter o atual. Editar só o nome mantém o resultado do último teste; trocar ID/segredo zera.
- Segredo do webhook: gerado no servidor e mostrado **uma única vez** (ou colado manualmente). Nunca há "revelar".
- "Testar conexão" (`src/lib/config/connection-tests.ts`):
    - Pixel: `POST /{pixel_id}/events` com `data: []` — a Meta valida token e permissão ANTES do corpo; "param data must be non-empty" = OK. Nenhum evento é criado.
      (Não use `GET /{pixel_id}`: o token da Conversions API costuma não ter permissão de leitura → "(#100) Missing Permission" mesmo funcionando para envio.)
    - Contas de anúncio: `GET /act_{id}?fields=name,account_status,currency`.
    - GA4: servidor de validação `/debug/mp/collect`. Ele **não valida o api_secret** → resultado "Atenção" (confirmar no DebugView).
- Cliente da Graph API: `src/lib/meta/graph.ts` (token em `access_token`, timeout 10s, sem logar token; captura headers de uso para o rate limit da Fase 7).

## Captura (Fase 4)

- **Script do site:** fonte em `src/tracker/trck.ts` → `bun run tracker:build` gera `public/t.js` (roda sozinho no `predev`/`prebuild`; o arquivo gerado não vai para o git).
    - Lê `/api/config/public` (só IDs públicos, só para origens autorizadas; até 3 tentativas, porque sem ela não há banner nem evento), carrega Pixel + gtag das contas ativas, mantém `trck_user_id` (cookie `_trck` no domínio raiz + localStorage), gera `_fbp`/`_fbc`, guarda UTMs (última origem, 90 dias), lê `client_id`/`session_id` via `gtag('get')` (fallback: cookies `_ga` e `_ga_*` GS1/GS2). Se faltar algum (1ª visita: a gtag não carregou em 1,5 s e o `_ga` ainda não existe), o PageView sai na hora, sem esperar a gtag; tenta de novo em 2, 5 e 15 s e reenvia o `identify` — sem client_id a compra iria ao GA4 com id sintético, sem origem.
    - UTMs ficam no localStorage de cada site e o `_fbc` vale nos dois: sem UTM na URL e com `_fbc` mais novo que as guardadas, elas são descartadas (são de campanha anterior); o servidor mantém as do visitante.
    - Modo teste: cookie `_trck_teste` = `1` (link `?rw_teste=1`) ou `s` (o painel marcou o visitante: a resposta do `identify` traz `test`). Com `s` o envio não leva `test: true` e o painel pode desmarcar; com `1` só "Sair" ou `?rw_teste=0`.
    - `data-cookies="/rw/cookies"` na tag: rota do PRÓPRIO site (`frontend` e `vsl`, `lib/persist-cookies.ts`, cópias idênticas) que reemite os cookies já gravados com o prazo inteiro, porque o Safari limita a 7 dias os de script. `persist()` pede sem corpo: `consent` na escolha (365 dias), `id` a cada página com aceite (400) e `aff` só na chegada com `?aff=` (30, sem esticar). Se falhar, vale o cookie do script. NÃO dá para fazer no track: `track.rastrewin.com` é um CNAME para outro domínio, e o Safari aplica os mesmos 7 dias. Mudou um prazo no `t.js`, mude lá.
    - `data-skip="/a /b"` na tag: caminhos fora do rastreamento (sem banner, Pixel, gtag nem envio; a escolha feita ali vale). No rastrewin.com é `TRCK_SKIP` (`frontend/lib/track.ts`): token do pedido de privacidade, `/admin` e área do cliente.
    - Pixel com `autoConfig` desligado e `disablePushState`: sem `SubscribedButtonClick` nem PageView automático, que não têm par na CAPI.
    - Decora links de checkout (`src`=trck_user_id + UTMs + fbc/fbp, que o SimIntPay repassa) e WhatsApp (`Ref: <id>` na mensagem). Cliques disparam InitiateCheckout/Contact (desliga com `data-no-auto`; o rastrewin.com usa `data-no-auto`, e lá o InitiateCheckout sai só pelo código da landing, quando o checkout abre).
    - `trck('track', nome, dados)` → Pixel (`eventID`) + gtag + `/api/event` com o MESMO event_id. `Purchase` é recusado (só webhook).
    - Na gtag, o evento sempre leva `items` quando há produto (o GA4 exige em begin_checkout/view_item/add_to_cart): com `content_ids`, um item por id; sem eles, `{ item_name: content_name }`.
    - O Pixel só recebe `external_id` (no `fbq('init')`). Email/telefone do `identify` vão só pela CAPI: o `fbevents.js` ignora um 2º `fbq('init')` com dados quando o 1º já tinha `external_id`, e `fbq('set', 'userData')` só vale para pixels do Shopify.
    - Dados do `identify` vão junto nos eventos seguintes da página (evita corrida).
- **Consentimento (LGPD), antes de tudo:** o `t.js` só rastreia depois do aceite de "Marketing e medição" no banner (`src/tracker/consent-banner.ts`, Shadow DOM). Detalhes na seção "Privacidade e LGPD".
- **Endpoints públicos** (`src/app/api/identify`, `src/app/api/event`, `src/app/api/video`, `src/app/api/consent`, `src/app/api/config/public`): origem (CORS via `allowed_origins`) → rate limit → limite de corpo → Zod (`src/lib/tracking/schemas.ts`). IP/UA/geo sempre do servidor. Campo AUXILIAR ruim (URL, UTM, fbc/fbp, ids do GA, dados do lead) é cortado ou vira vazio e nunca recusa o envio; ids, nome do evento, consentimento, afiliado e valor são rígidos.
    - Limites: identify 30/min (burst 15), event 120/min (burst 40), por IP. Corpo: 8 KB / 16 KB.
    - `/api/event` responde 202 e envia à Meta em `after()`; dedup por `event_id` (repetido → `duplicate: true`, sem reenvio).
    - **Vídeo:** `trck('video', {...})` no `t.js` vai direto para `/api/video` (30/min, burst 10, corpo de 2 KB), que grava um resumo por play em `video_views` (`src/lib/tracking/videos.ts`). **Não é evento:** não chama Pixel/gtag, não vai à CAPI nem ao `events_log`. Cada envio só aumenta o progresso (`greatest`), e um `view_id` de outro visitante não é sobrescrito.
- **Proxy reverso obrigatório em produção** (Caddy/nginx de `deploy/`): o IP vem SÓ do `X-Real-IP` que o proxy sobrescreve, ou do ÚLTIMO IP do `X-Forwarded-For` (`src/lib/http/client-ip.ts`, regra única para geo, Meta, rate limit e login). `cf-connecting-ip` é ignorado (forjável sem Cloudflare). Ver Fase 8.
- **Config em memória** (`src/lib/tracking/runtime-config.ts`): cache de 30 s com tokens decifrados; as actions de Configurações chamam `invalidateRuntimeConfig()`.
- **Meta CAPI:** `src/lib/meta/capi.ts` (montagem + envio a TODOS os pixels ativos); normalização/hash em `src/lib/tracking/normalize.ts` (telefone BR sem DDI ganha 55; com `+`/`00` mantém).
- **Geo:** `src/lib/geo` lê `data/geo/dbip-city-lite.mmdb` (DB-IP Lite, **CC BY 4.0 — manter a atribuição no rodapé do painel**). `bun run geo:download` (local); no Docker, estágio `geo` (o CI roda todo mês para atualizar). `geo_region` = UF no Brasil.
- **Testes unitários:** `bun run test` (API do node:test, rodada pelo `bun test`, com `--conditions=react-server` por causa do `server-only`). Arquivos `*.test.ts` ao lado do código.

## Vendas (Fase 5)

- **Contrato SimIntPay** ("API de vendas"): POST com JSON exato + `x-simintpay-signature` = HMAC-SHA256 hex do corpo bruto com o segredo do webhook (`settings.webhook_token_enc`). Eventos: purchase_approved, purchase_refunded, chargeback, refund_requested, card_declined, pix_generated, pix_expired. Valores em CENTAVOS, sem moeda (usa `settings.currency`). Fonte: `Grupo-SIM/simintpay` → `docs/central-sales-api.md` e `backend/src/modules/platform-core/platform-sales-events.service.ts`.
- **Endpoint** `src/app/api/webhook/compra/route.ts`: rate limit → corpo ≤ 64 KB → segredo configurado (senão 503) → assinatura (`src/lib/sales/signature.ts`; inválida = 401, nada gravado) → Zod (`src/lib/sales/simintpay.ts`; campo auxiliar ruim é cortado ou vira vazio, não recusa a venda) → idempotência por `eventId` (`webhook_events`) → UPSERT por `transaction_id` (`src/lib/sales/process.ts`) → 200; envios em `after()`.
- **Status com precedência** (`nextStatus`): pending/declined/expired < approved/refund_requested < refunded/chargeback. Evento atrasado não desfaz reembolso; no mesmo nível, aviso mais velho que outro já processado do pedido (`webhook_events`) não troca o status.
- **Afiliado da venda** (`purchases.affiliate_code/affiliate_commission/affiliate_name`): ver "Afiliado, cookie necessário" em Privacidade. Reembolso/chargeback não reescrevem a receita nem a comissão; o detalhe da venda mostra a comissão como revertida.
- **Atualização preserva dados:** eventos seguintes (reembolso etc.) vêm sem tracking/email — só campos com valor sobrescrevem; UTMs trocam só em conjunto. Evento sem ligação mantém a ligação anterior inteira (visitante e aceite).
- **Ligação venda → visitante** (`matchVisitor`): `tracking.src` (formato trck_user_id) → hash do email → hash do telefone. Resultado em `purchases.match`. O rastrewin.com abre o checkout com `src`/UTMs/fbc/fbp na URL (`withTracking` em `frontend/lib/track.ts`), então o `src` chega mesmo se o comprador usar outro email.
- **Envio** (`src/lib/sales/deliver.ts`, função única para webhook e reenvio; trava em memória por compra):
    - Meta: `Purchase`, `event_id = purchase_<transactionId>`, valor BRUTO; `action_source` = website (com UA do visitante) ou `system_generated` (sem visitante); até 7 dias. Só a 1ª compra: renovação/recompra (`renewal` do backend → `is_renewal`) fica só no Faturamento.
        - Id do produto: o backend repassa o plano do cadastro (`plan`: basico, pro, vip) em `purchase_approved`, `pix_generated` e `card_declined`; ele vira o id do item principal (`toPurchaseFields`), igual ao `content_ids` do InitiateCheckout do site. Sem `plan`, fica o id da oferta do SimIntPay.
        - `user_data`: o que o webhook não trouxer (em/ph/fn/ln) vem do visitante ligado; `country` padrão `br` sem geo (a Meta pede sempre); sem `_fbc`, o `fbc` é montado do `fbclid` (`fbcFromFbclid` em `src/lib/meta/capi.ts`: `fb.1.<ms>.<fbclid>`, maiúsculas preservadas).
        - `custom_data` sem `num_items` (a Meta diz que é só para InitiateCheckout).
    - Meta: `AddPaymentInfo` (`src/lib/sales/add-payment-info.ts`) em `pix_generated`, `card_declined` e na aprovação de pedido que ainda não teve um (`purchase_approved`: cartão aprovado de primeira, que o SimIntPay não avisa de outro jeito, ou Pix com o aviso de gerado atrasado; sai ANTES do Purchase, com horário 1 s antes), uma vez por pedido (`event_id = addpaymentinfo_<transactionId>`, gravado em `events_log`, então aparece em Eventos e na jornada), com os mesmos dados de correspondência e `custom_data` do Purchase (`saleCustomData`/`salePerson` em `deliver.ts`), mais `payment_method` (`pix` ou `credit_card`, de `purchases.payment_method` via `metaPaymentMethod` em `simintpay.ts`; outro meio não envia o campo). A Meta DESCARTA o `payment_method` (só guarda os parâmetros padrão de comércio: value, currency, contents, content_ids, content_type, order_id; visto em 29/11/2026), então ele não separa públicos. Regra pura em `addPaymentInfoSkipReason` (`simintpay.ts`): visitante com aceite, sem renovação, até 7 dias, e pedido ainda pendente/recusado (Pix gerado, cartão recusado) ou venda ativa (aprovação). Só Meta (não vai ao GA4). Recusado ou não enviado, é reenviado com o mesmo `event_id` (`retryPaymentSignals`), nos momentos de `retry-schedule.ts` contados do evento (`isRetryWindow`, sem contador), só aos pixels que não confirmaram; fora teste, renovação e revogado.
    - Meta: `PixGerado` (`pix_generated`) e `CartaoRecusado` (`card_declined`), eventos personalizados enviados junto com o AddPaymentInfo pelo mesmo código (`deliverPaymentStep` em `add-payment-info.ts`, nome por `paymentStepEvent` em `simintpay.ts`), com os mesmos dados e regras, um por pedido e tipo (`event_id = pixgerado_<transactionId>` / `cartaorecusado_<transactionId>`, em `events_log`). São eles que os públicos "Pix gerado sem compra" e "Cartão recusado sem compra" usam (público por NOME de evento: a Meta descarta parâmetros personalizados). A aprovação não tem evento de etapa (quem pagou já é Purchase).
    - GA4 (`src/lib/ga4/mp.ts`): `purchase` com `client_id`/`session_id` da visita (sem visitante: client_id sintético estável), `timestamp_micros` até 72 h; com `consent` GRANTED (só sai para quem aceitou o banner).
        - Na web o MP não deduz geo/aparelho do client_id (sem eles fica "(not set)"): `visitContext` (`src/lib/ga4/mp.ts`) manda `user_location` (`country_id`, `region_id` `BR-<UF>`, `city`) ou, sem geo, `ip_override`, e `device.category` pelo UA.
    - Reembolso/chargeback → `refund` ao GA4 (só se a compra foi enviada; mesmo client_id, com `items` e a mesma localização/aparelho). Meta não recebe reembolso.
    - Modo debug do GA4 (`settings.ga4_debug`): valida no /debug/mp/collect e envia com `debug_mode`.
- **Reenvio automático:** `src/instrumentation.ts` → `src/lib/sales/retry.ts` a cada 5 min (não roda no build nem sem `DATABASE_URL`); cada destino segue o calendário de `retry-schedule.ts` (21 tentativas, da hora da venda a +6,5 dias). Só olha os últimos 7 dias e os destinos com conta ativa; o "Reenviar agora" do Administrador não gasta tentativa. O reenvio vai só aos pixels/propriedades que ainda não confirmaram (as respostas anteriores ficam em `response_meta`/`response_ga4` por destino): repetir para quem já recebeu duplicaria a compra no GA4.
- **Fuso horário do painel:** `settings.timezone` (IANA, padrão Brasília), escolhido em Configurações › Geral; formatação em `src/lib/time.ts`. Manter **America/Sao_Paulo**: é o fuso da CA #001. A CA #002 está em America/Noronha (decisão do usuário: não mudar; o painel mostra uma nota). Só o computador dele está no fuso do Acre — o Gerenciador de Eventos e o DebugView mostram o horário local de quem olha.

## Dashboard (Fase 6)

- **Filtro "Afiliado"** (`?afiliado=CODE`; sem o parâmetro = "Geral", tudo; `~todos` = "Afiliados", só o que veio de algum afiliado; `~sem` = "Sem afiliados"): menu com as três opções nessa ordem e, sob o título "Por afiliado", cada um pelo nome com o código apagado à direita (sem nome, o código). No painel o afiliado aparece pelo nome (código ao lado, apagado; venda que veio sem o nome usa o que outra venda do mesmo código trouxe, `affiliateNameSql` em `context.ts`) e "Sem afiliados" no card "Por afiliado". Regra ÚNICA em `affiliateFilter(sp, coluna)` (`context.ts`), aplicada em `revenue.ts`, `overview.ts`, `pages.ts` e `videos.ts` (eventos e plays pelo afiliado do visitante na época; vendas pelo da venda). Fica fora de Campanhas (gasto por anúncio não se divide por afiliado); na Visão geral o gasto/ROAS da Meta não é filtrado e o card avisa. Faturamento tem o card "Por afiliado" (receita conta tudo, vendas só as novas; receita líquida = após as taxas; "Líquido após comissão" = receita líquida menos a comissão; com "Sem afiliados" mostra a linha Sem afiliados, e só fica vazio sem nenhuma venda).
- **Consultas** em `src/lib/dashboard/` — todas dentro de `withDashboard()` (`context.ts`): UMA transação `readAsUser` (RLS), lê fuso/moeda e resolve o período da URL (`period.ts`, padrão hoje; presets no modelo do Gerenciador de Anúncios: hoje, ontem, hoje e ontem, 7/14/28/30/90 dias, esta semana, semana passada, este mês, mês passado, máximo e personalizado; os "Últimos N dias" terminam ONTEM, como na Meta; personalizado acima de `MAX_CUSTOM_DAYS` = 366 dias usa os mais recentes, com `clipped` e aviso na tela). Agregações em SQL; dias agrupados com `at time zone <fuso do painel>`.
- **Definições** (mostradas no ⓘ de cada KPI): usuários únicos = trck_user_id distintos com evento no período; compras = vendas novas (approved/refund_requested, sem renovações) por `occurred_at`; conversão = compras ÷ usuários; receita = soma do valor BRUTO de todas as vendas, renovações incluídas; reembolsos por `refunded_at`; gasto = Meta (mesmo cache de Campanhas); ROAS geral = receita das vendas novas ÷ gasto.
    - **Funil por PESSOAS**: Visitou (PageView) ⊇ Checkout (InitiateCheckout entre quem visitou) ⊇ Comprou (compradores entre os do checkout). Compras sem ligação/checkout aparecem numa nota (nunca passa de 100%).
    - Deltas (`previousRange` em `period.ts`): "Este mês" × os mesmos dias do mês anterior; "Mês passado" × o mês inteiro antes dele; os demais × o mesmo número de dias logo antes; "Máximo" não compara. As consultas usam o intervalo anterior `[prevStart, prevEnd)` (nos filtros de mês ele não encosta no atual). "novo" só quando antes era 0 e agora não; sem base → "sem comparação".
- **Páginas** (`src/lib/dashboard/pages.ts`): página = domínio + caminho sem query/hash/barra final (`page-url.ts`: `pageKey` em JS e `pageKeySql` em SQL fazem o mesmo). Uma pessoa conta em TODA página que viu; checkout/compras = dos que viram, no período (compras sem renovação).
- **Vídeos** (`src/lib/dashboard/videos.ts`, matemática pura em `video-stats.ts`): plays de `video_views` por `started_at`; curva de retenção = % dos plays que chegaram a cada ponto (`max_position_s`); "chegou ao botão" usa o `cta_s` que o site informa.
- **Telas de erro**: `src/app/painel/error.tsx` troca só o conteúdo (o menu continua); `src/app/error.tsx` e `src/app/not-found.tsx` cobrem o resto.
- **Saúde** (`src/lib/health/`): venda de que o reenvio desistiu aparece até 14 dias da venda; 10 min sem sinal do backend (contados do início do app, se nunca chegou) e opções de teste ligadas (código da Meta, debug do GA4) também avisam. Uma consulta por vez na transação: o `pg` vai deixar de aceitar em paralelo.
- **Detalhes** (payload/resposta Meta e GA4, webhook bruto) só ao abrir o modal: Server Actions `src/app/painel/{eventos,faturamento}/actions.ts` → `src/lib/dashboard/details.ts` (readAsUser).
- **Gráficos** (`src/components/charts/`, skill dataviz): um eixo por gráfico; cor por papel/entidade; todo gráfico tem "Ver tabela"; filtros numa linha (`src/components/dashboard/filters.tsx`, estado na URL, conteúdo esmaece ao recarregar). Componentes cliente não recebem funções do servidor — use `kind: "int" | "money"`.
- **Paleta de gráficos** (`--viz-*` em `globals.css`, validada com `validate_palette.js` nas superfícies reais #fdfefd / #0b120f): claro `#159946,#098faa,#c37e05,#5b17cf,#d0255e`; escuro `#18af4f,#0aa3c1,#c88005,#a274f0,#ea5587` (ordem fixa verde→ciano→âmbar→violeta→rosa). O neon da UI é claro demais para gráfico no escuro — não use `--primary` em marcas de dados. Funil: `--viz-fun-*` (validado com `--ordinal`); mapa: `--viz-seq-*`; status: `--status-*` (sempre com ícone + rótulo).
- **Mapa**: `react-simple-maps` + malha oficial do IBGE (`src/components/charts/geo/br-uf.topo.json`, códigos IBGE → UF em `src/lib/geo/br-states.ts`). Créditos "Malha: IBGE" e DB-IP no rodapé.
- KPIs: número nunca quebra; fonte reduz conforme o tamanho do valor no celular.

## Campanhas (Fase 7)

- **Convenção de UTM** (o SimIntPay só repassa utm_*/src/fbc/fbp, então o ID vai DENTRO da UTM). Parâmetros de URL dos anúncios (texto em `src/components/campaigns/utm-guide.tsx`):
  `utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_term={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}`
  Em 03/11/2026 a conta do usuário (act_269366881996053) NÃO tinha url_tags — ele precisa configurar.
- **Atribuição** (`src/lib/campaigns/build.ts`, puro/testado): ID do anúncio (fim do utm_content) > ID do conjunto (utm_term) > ID da campanha (utm_campaign) > nome da campanha. Venda de anúncio sem entrega no período é atribuída pela estrutura da conta (`rowsForSales` em `structure.ts`, linha zerada). Sem match → "Sem campanha identificada" (só na visão "todas as contas"). ROAS = receita BRUTA ÷ gasto; CPA = gasto ÷ vendas atribuídas (sem gasto, "—"). Ao lado, compras que a própria Meta reporta (use_unified_attribution_setting=true).
- **Insights** (`src/lib/meta/insights.ts`): uma chamada por conta e período, `level=ad`, diário se ≤ 90 dias, paginação até 10 páginas.
- **Cache + limite** (`src/lib/campaigns/cache.ts`, `limiter.ts`): tabela `meta_insights_cache`; válido 1 h (período com hoje) / 12 h (passado); vencido → mostra cache e atualiza em `after()`. Cópia de período passado buscada antes do fim dele está pela metade: busca na hora (sem poder, mostra com aviso de parcial) e nunca serve de comparação. Limite próprio por conta: ≥ 10 s entre chamadas, ≤ 60/h (`MAX_PER_HOUR` em `limiter.ts`, que a faixa de status também mostra), pausa de 15 min se uso da Meta > 50% ou erro de limite; "Atualizar agora" a cada 15 min. Chamada que nem chegou à Meta (rede/abortada) não conta. Conta em `development_access` (600 pontos/h na Meta).
- **IMPORTANTE (Next 16 + partialPrefetching):** a página pode ser pré-renderizada no request e o Next ABORTA I/O dessa renderização. Antes de efeitos colaterais/chamadas externas no render, use `await connection()` (feito em `src/lib/campaigns/query.ts`) — sem isso a chamada à Meta era disparada, abortada e consumia o limite.
- **Fuso da conta** (`zone.ts`): lido com a estrutura (`timezone_name`); se difere do painel, Campanhas e o Gasto da Visão geral mostram uma nota (nenhum número é deslocado).
- Tabela da árvore: Impressões e CTR somem abaixo de 1400 px para caber sem rolagem.

## Retenção, segurança e go-live (Fase 8)

- **Limpeza diária** (procedure em `drizzle/0005_retention.sql`/`0006`, hoje `0017_sale_payload_retention.sql`) **agendada pelo APP, sem pg_cron**: `src/lib/maintenance/scheduler.ts` (ligado no `instrumentation.ts`) confere a cada 15 min e chama `runRetentionIfDue()` (`src/lib/maintenance/retention.ts`).
    - Roda uma vez por dia a partir das **03:15 Brasília** (06:15 UTC). Se o app estava fora do ar no horário, roda quando voltar; após falha, tenta de novo em 1 h.
    - Executa como **app_service** (único papel com EXECUTE; ele já podia alterar essas linhas) com trava `pg_try_advisory_lock(726401115)` numa conexão dedicada: nunca duas ao mesmo tempo, nem com várias instâncias. A trava é liberada no `finally`; se falhar, a conexão é descartada.
    - Zera `payload_meta/response_meta/payload_ga4/response_ga4` do `events_log` com mais de 14 dias, em lotes de 5.000 com COMMIT (a linha fica). Índice parcial `events_log_retention_idx` só cobre linhas com payload.
    - **Prazos LGPD** — constante ÚNICA `RETENTION_DAYS` em `src/lib/maintenance/retention.ts` (o executor passa por nome para a procedure, que tem os mesmos padrões): IP/navegador de `events_log` e `visitors`, e os envios guardados das vendas (`payload_*`, `response_*` e `refund_response_ga4` de `purchases`, que trazem o IP), 90 dias (mínimo 8: a CAPI aceita compra de até 7 dias); corpo bruto do webhook (`webhook_events.payload` → `{"redacted": true}`, `purchases.webhook_raw`) 90 dias; visitante sem atividade (`updated_at`) 395 dias → linha apagada (eventos e plays ficam com o id aleatório); dados pessoais de `purchases` 5 anos → anonimizados (valor, data, status, produto, UTMs ficam); `consent_records` 5 anos; hashes de `privacy_erasures` 30 dias. Contagens em `maintenance_runs.details` (o card de Manutenção mostra).
    - Também apaga sessões/verificações vencidas há 1 dia e `meta_insights_cache` com 30+ dias. Registra cada execução em `maintenance_runs` (painel: Configurações › Geral › "Manutenção e servidor").
    - É PROCEDURE sem SECURITY DEFINER e sem `SET search_path` (os dois impedem COMMIT): todo nome é qualificado com schema. Policies `owner_maintenance` só para o dono (caso ele não seja superusuário).
    - Teste: `bun run test:retention` (procedure + executor pela conexão real do app). Rodar à mão: `CALL app_private.run_retention();`. Logs: `docker compose logs app | grep retenção`. Histórico: tabela `maintenance_runs`.
- **IP confiável:** o app só confia no `X-Real-IP` sobrescrito pelo proxy da mesma VPS; a porta 3000 fica em `127.0.0.1` (compose). O cartão de Manutenção mostra o IP visto e alerta "Proxy sem X-Real-IP".
- **CSP** (`next.config.ts`): sem nonce (nonce é incompatível com Cache Components/PPR), então `script-src 'self' 'unsafe-inline'`; vale para as páginas, fora de `/api` e `/t.js`. Recurso externo novo no painel (fonte, imagem, API chamada do navegador) precisa entrar na CSP.
- **Go-live:** `docs/go-live.md` (VPS + Caddy ou nginx), arquivos em `deploy/` (compose só com imagens do GHCR, `Caddyfile`, `nginx.conf`). A URL do webhook (`https://track.rastrewin.com/api/webhook/compra`) e o segredo são cadastrados pelo time do SimIntPay (`WEBHOOK_URL`/`WEBHOOK_SECRET` da integração da plataforma).

## Regras de tracking (não quebrar)

- Meta CAPI: SHA-256 em em/ph(só dígitos)/fn/ln/ct/st/country/external_id. `ln` = só o ÚLTIMO nome (`normLastName`: "da Silva" → "silva"), igual ao que sai do nome completo do webhook. **Não** hashear fbp, fbc, IP, user_agent. Sempre IP+UA, `action_source: "website"`, `event_id` igual ao do Pixel.
- GA4: eventos web via **gtag no navegador** (measurement_id vindo da config). Measurement Protocol **só** para a compra do webhook, com o mesmo `client_id`/`session_id`. Nunca duplicar no MP o que a gtag já enviou.
- Eventos vão para **todos** os destinos ativos; a resposta de cada destino fica no log.
- **Sem aceite de marketing, nada vai à Meta nem ao GA4** (nem a compra). Ver "Privacidade e LGPD".

## Privacidade e LGPD

Guia para o dono do produto (o que foi feito e o que personalizar): [docs/lgpd.md](docs/lgpd.md).

- **Banner** (`src/tracker/consent-banner.ts`, montado pelo `t.js`): entra com o HTML lido, no FIM do `<body>` (no início, antes da hidratação, o React recria a página: erro #418; esperar o `load` atrasava a captura em segundos, por causa do vídeo); no 1º Tab passa para o início. Shadow DOM, não bloqueia a página, "Recusar" com o MESMO destaque de "Aceitar todos". Categorias: Necessários (só o cookie da escolha) e Marketing e medição (tudo o resto). Textos, versão e link da política vêm do painel (Configurações › Privacidade → `settings.consent_texts/consent_version/privacy_policy_url`), com padrão em `src/lib/privacy/consent-texts.ts`.
- **Antes do aceite o `t.js` não faz nada** (única exceção: o cookie necessário `_trck_aff`, abaixo): sem `_trck`/`_fbp`/`_fbc`, sem UTMs no localStorage, sem Pixel/gtag, sem identify/event/video. `trck(...)` antes do aceite é DESCARTADO (não fica em fila). Escolha no cookie `_trck_consent` (`{ id, v, m }`, 365 dias, `CONSENT_DAYS`); versão diferente da atual = pergunta de novo.
- **Afiliado, cookie necessário `_trck_aff`:** o `t.js` lê `?aff=` (e só ele: `?ref=` é comum em links de outros sites e trocava o código) da URL ANTES de qualquer consentimento e grava `_trck_aff` no domínio raiz (30 dias, último clique, `Secure`, `SameSite=Lax`, valor `^[A-Za-z0-9_-]{3,40}$`, só o código, sem id de visitante). Ele sobrevive à recusa e à revogação (`clearMarketingStorage` não o apaga). O código só vai ao servidor DEPOIS do aceite (campo `aff` de `identify`/`event`, gravado em `visitors.affiliate_code` e copiado para `events_log` e `video_views`, como as UTMs); sem `consent` o servidor continua ignorando tudo. A venda recebe o afiliado do evento da SimIntPay (`affiliate: { code, commissionCents, name? }`, fonte da verdade, não depende de consentimento); `tracking.aff` é só reserva do código, sem comissão. Depois da aprovação código e comissão ficam fixos (`postApprovalOnly`); só nova aprovação do mesmo pedido os atualiza.
- **Aceite:** `start()` cria o visitante, carrega Pixel e gtag (Consent Mode `granted`), identify + PageView. **Recusa** de quem já tinha visitante (aceite anterior ou de antes do banner) vira **revogação**: `revoke` no servidor, `gtag consent denied`, `fbq consent revoke`, apaga `_trck`, `_fbp`, `_fbc`, `_ga*`, `_gid`, `_gcl_au`, `_trck_utm` e recarrega. A recusa vale na hora em todas as abas: `allowed()` relê `_trck_consent` antes de cada envio. `trck('consent', 'open')` reabre as preferências (link no rodapé dos sites); `data-no-banner` + `trck('consent', { marketing })` para banner próprio.
- **Servidor:** `POST /api/consent` (`src/lib/privacy/consent.ts`) grava `consent_records` (id aleatório da escolha, ação, versão, origem, página SEM query; **sem IP nem navegador**) e aplica em `visitors.consent_marketing`/`consent_at`; na recusa/revogação zera fbc, fbp e ids do GA do visitante e tira query e `#` (fbclid, gclid, UTMs) de `visitors.landing_url` e do `events_log.event_source_url` dele. `identify`, `event` e `video` exigem o campo `consent` (versão) no corpo: sem ele respondem `ignored` (t.js antigo em cache não grava nada).
- **Direitos do titular (acesso e exclusão):** formulário em `rastrewin.com/privacidade/solicitacao` → backend (`backend/src/privacy/`, link de confirmação por email) → track por rota ASSINADA (mesmo segredo/assinatura das vendas; corpo com `action` e `sent_at` ≤ 5 min): `POST /api/privacy/export` e `POST /api/privacy/erase` (`src/lib/privacy/signed-request.ts`, `subject.ts`). A pessoa é achada pelo hash do email/telefone (`normalize.ts`) e pelos `trck_user_id` ligados a ela.
    - **Erase** (uma transação): apaga `visitors`, `events_log`, `video_views`; em `consent_records` zera `trck_user_id` (a prova fica anônima); anonimiza `purchases` (ficam valor, data, status, produto, UTMs; `marketing_consent = false`, então envio pendente não sai) e troca o `payload` de `webhook_events` por `{"redacted": true}`. Registra em `privacy_erasures` contagens, hashes e `ga_client_ids` (GA4 não tem API aqui: o painel lista para apagar à mão no Explorador de usuários e "Concluído no GA4" zera a lista).
    - **Lápide de 30 dias:** venda que chega para hash em `privacy_erasures` dos últimos 30 dias é gravada sem email/nome/telefone/tracking (`isErased` no webhook). Depois disso a pessoa é nova (cadastro novo passa pelo banner de novo).
    - Arrays em SQL bruto vão como literal (`pgTextArray`): o `sql` do Drizzle expande array JS em vários parâmetros.
- **Compra:** `purchases.marketing_consent` = o visitante ligado à venda aceitou (`process.ts`). Sem `true`, ou se o visitante revogou depois (`revokedSale` em `src/lib/tracking/revoked.ts`), `deliver.ts` não envia Purchase à Meta nem ao GA4 e o reenvio ignora a venda; o Faturamento mostra "Sem consentimento (não enviada)". O refund só sai para compra já enviada ao GA4. O webhook só enriquece o visitante (email/telefone) se ele aceitou. O MP leva `consent: { ad_user_data, ad_personalization: GRANTED }`.

## Banco e migrations

- Schema em `src/db/schema/` (`app.ts` = nossas tabelas; `auth.ts` = gerado pelo Better Auth, com ajuste de timezone).
- `bun run db:generate` gera SQL em `drizzle/` a partir do schema. SQL de segurança é migration custom: `bun run db:generate --custom --name=<nome>`.
- `bun run db:migrate` aplica as migrations como dono do banco e sincroniza a senha do `app_login` a partir da `DATABASE_URL`.

## Comandos

```bash
docker compose up -d db          # Postgres local (postgres:18 oficial)
bun run db:migrate               # aplica migrations (papéis, RLS)
bun run create-admin -- --email voce@empresa.com --name "Seu Nome"   # pede a senha sem mostrar
bun run delete-user -- --email voce@empresa.com                      # apaga usuário (e sessões)
bun run test:rls                 # 30 verificações de segurança do banco
bun run security:check           # regras de segurança no código (--url <site>: de fora, só leitura); ver SECURITY.md
                                 # rota que delega as proteções a um auxiliar: registre-o em ROUTE_GUARDS (scripts/security-check.ts)
bun run test:retention           # limpeza diária — procedure + executor do app, de verdade
bun run geo:download             # base de geolocalização (uma vez; ~127 MB em data/geo)
bun run test                         # testes unitários (normalização/hash, IP, rate limit, CAPI, validação)
bun run dev                      # desenvolvimento (http://localhost:3000)
bun run build                    # build de produção (gera .next/standalone)
bun run lint && bun run check-types
```

O `bun run build` local lê o `.env`; o Docker/CI não. Para reproduzir o CI: `docker compose build app`.

Produção (imagem do GHCR):

```bash
docker compose up -d db
docker compose --profile tools run --rm migrate
docker compose run --rm -it app node scripts/create-admin.mjs --email voce@empresa.com --name "Seu Nome"
docker compose up -d app
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
