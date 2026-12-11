# 0013 · Aba Funil e card do funil com 6 etapas

Status: **código concluído** em 11/12/2026 (plano escrito e aprovado em 11/12/2026). Validação do usuário e publicação pendentes, ver o fim. Mockups aprovados pelo usuário em 11/12/2026.

Progresso:

- [x] Etapa 0 · mockups aprovados em 11/12 (aba Funil e card da Visão geral, versão C com "Landing Page")
- [x] Etapa 1 · consulta única do funil
- [x] Etapa 2 · "Página carregou" da Meta
- [x] Etapa 3 · card da Visão geral com 6 etapas
- [x] Etapa 4 · aba Funil: menu, cards do topo e jornada completa
- [x] Etapa 5 · tempo entre etapas
- [x] Etapa 6 · funil por campanha
- [x] Etapa 7 · documentação
- [x] Etapa 8 · validação local

## Objetivo

Mostrar no painel a jornada inteira do lead, do anúncio à compra, em ordem e em pessoas, para saber em que etapa
o funil perde gente sem precisar montar o relatório à mão.

**Por quê:** hoje o card "Funil" da Visão geral tem 3 etapas (Visitou → Checkout → Comprou) e esconde as duas
maiores perdas: entrar na VSL e não dar play (106 de 142 pessoas de 07 a 11/12) e chegar ao formulário e não
começar a preencher (16 de 18). O relatório de 11/12 foi montado lendo Eventos página por página e a jornada de
39 visitantes.

## Fora do escopo

- Mudar a VSL, a landing ou o formulário. A aba só mede. As propostas para o formulário foram recusadas em 08/12 e
  não voltam aqui.
- Alertas automáticos de queda de etapa.
- Comparar com o período anterior dentro da jornada (os cards do topo comparam, como nas outras abas).
- Migration: o índice `events_log (event_name, created_at)` já cobre as contagens.

## Como fica para quem usa

Referência visual: os mockups aprovados (aba completa e card C com "Landing Page").

### Card "Funil" da Visão geral

- 6 etapas: **VSL → Play → Landing Page → Cadastro → Pagamento (Pix ou cartão) → Comprou**.
- Descrição: "Pessoas que entraram na VSL → deram play → foram à landing page → se cadastraram → geraram o pagamento
  → compraram, no período."
- Cada linha mostra pessoas e "% da etapa"; o tooltip mostra também "% do topo", como hoje.
- Rodapé com o link "Ver funil completo →", que leva para a aba Funil com o período, a conta e o afiliado da página.
- "Ver tabela" lista as 6 etapas.
- Sai a etapa "Checkout": ela dispara no mesmo clique do Cadastro (`frontend/app/page.tsx`, linhas 257 a 268) e fica
  sempre perto de 100%.

### Aba "Funil" (nova)

- No menu, logo depois de "Visão geral". No celular, fica em "Mais" (D4).
- Mesmos filtros das outras abas: período, conta de anúncios e afiliado. Mesma nota dos visitantes de teste.
- **Cards do topo:**
    - Pessoas na VSL;
    - Clicaram no botão, com o "% de quem entrou na VSL";
    - Cadastros, com o custo por cadastro;
    - Compras, com quantas pessoas geraram pagamento sem comprar.
- **Jornada completa:** 16 etapas em 4 blocos. Cada etapa mostra pessoas, "% da etapa anterior" e custo por pessoa:
    - Anúncio (números da Meta): Impressões, Cliques no link, Página carregou;
    - VSL: Entrou na VSL, Deu play, Assistiu 25%, Liberou o botão, Clicou no botão;
    - Landing: Chegou à landing, Viu os planos, Chegou ao formulário, Começou a preencher;
    - Cadastro e pagamento: Concluiu o cadastro, Foi ao checkout, Gerou Pix ou tentou cartão, Comprou.

    A etapa com o menor "% da etapa anterior" ganha a etiqueta "maior perda %". A etapa que perde mais pessoas em
    número ganha a etiqueta "maior perda". As duas ficam fora do bloco Anúncio e só entram etapas com 10 pessoas ou
    mais na etapa anterior, para que 1 pessoa não vire "maior perda".

- **Tempo entre etapas** (mediana, entre a primeira vez de cada pessoa em cada etapa):
    - play → clique no botão;
    - landing → começou o formulário;
    - landing → cadastro;
    - cadastro → pagamento;
    - tempo na landing de quem não se cadastrou.

    Mostra "—" quando há menos de 2 pessoas com o par.

- **Por campanha:** gasto e pessoas em VSL, Play, Botão, Landing, Cadastro e Compra, por campanha. Usa a mesma
  regra de IDs da aba Campanhas (anúncio → conjunto → campanha) e tem uma linha "Sem campanha" (direto, orgânico,
  UTM sem ID). Quem veio por mais de uma campanha aparece em mais de uma linha.
- Com o filtro de afiliado ligado, o bloco Anúncio, o custo por pessoa e o gasto mostram "—", porque o gasto não é
  separado por afiliado. É a mesma regra do ROAS da Visão geral.

## Decisões (recomendação marcada)

- **D1 · Como cada etapa conta.** **Recomendado:** cada etapa conta as pessoas únicas que fizeram aquela ação no
  período, sem exigir a etapa anterior. É a regra das abas Vídeos e Páginas, então os números batem entre as abas,
  e "Comprou" fica igual ao card "Compras" (vendas novas, sem renovação). Consequência: uma etapa pode passar de
  100% da anterior (exemplo: um anúncio que manda direto para a landing). Mostra o número real e um tooltip
  explicando. Alternativa: só conta quem passou pela etapa anterior. Muda 1 a 3 pessoas por etapa hoje, mas esconde
  quem entra pelo meio. Também muda o card de hoje, que encadeia Visitou ⊇ Checkout ⊇ Comprou e avisa das compras
  "fora do funil": com D1 esse aviso sai.
- **D2 · Como separar VSL e landing sem fixar domínio no código.** **Recomendado:**
    - VSL = páginas que tiveram play de vídeo (`video_views.page_url`), a mesma regra da taxa de play da aba Vídeos;
    - Landing = as outras páginas rastreadas.

    As páginas são comparadas por domínio + caminho (`pageKeySql`). Assim, um domínio novo de VSL funciona sem mudar
    o código.

- **D3 · "Página carregou".** **Recomendado:** ler `landing_page_view` das `actions` que a consulta de insights já
  traz e somar `actions` à consulta de totais da conta. A busca na Meta é a mesma, sem chamada nova. Uma cópia do
  cache feita antes desta versão não tem esse número e mostra "—" até a próxima atualização (no máximo 1 hora para
  períodos com hoje). Alternativa: tirar a etapa da aba.
- **D4 · Lugar no celular.** **Recomendado:** a aba entra em "Mais", e a barra inferior fica como está.

## Etapas

### Etapa 1 · Consulta única do funil

- Novo `track/src/lib/dashboard/funnel.ts`, com uma função que recebe a transação e o contexto do painel (período,
  fuso, filtros de afiliado e conta, visitantes de teste fora) e devolve as pessoas de cada etapa:

    | Etapa                            | Fonte                                      |
    | -------------------------------- | ------------------------------------------ |
    | Entrou na VSL / Chegou à landing | `PageView`, separado pela regra do D2      |
    | Deu play                         | `VSLStart`                                 |
    | Assistiu 25%                     | `VSLProgress` com `percent` ≥ 25           |
    | Liberou o botão                  | `VSLCTAUnlock`                             |
    | Clicou no botão                  | `CTAClick` com `button = quero_conhecer`   |
    | Viu os planos                    | `ViewContent`                              |
    | Chegou ao formulário             | `SectionView` com `section = formulario`   |
    | Começou a preencher              | `RegistrationStart`                        |
    | Concluiu o cadastro              | `CompleteRegistration`                     |
    | Foi ao checkout                  | `InitiateCheckout`                         |
    | Pagamento                        | `AddPaymentInfo`                           |
    | Comprou                          | `purchases`, mesma regra do card "Compras" |
    - `percent`, `button` e `section` vêm de `payload_meta->'data'->0->'custom_data'`, como a jornada já lê
      (`journey.ts`).
    - Uma só consulta com `count(distinct trck_user_id) filter (...)` por etapa, sobre o índice
      `(event_name, created_at)`.

- Funções puras ao lado (% da etapa, maior perda, custo por pessoa, mediana), com testes `node:test` em
  `funnel.test.ts`, porque o `track` já tem essa suíte.
- Conferir o plano de execução da consulta (`EXPLAIN`) no Postgres local, com volume semeado.

### Etapa 2 · "Página carregou" da Meta (D3)

- `track/src/lib/meta/insights.ts`: ler `landing_page_view` de `actions` nas linhas por anúncio e somar `actions`
  aos campos de `fetchAccountTotals`.
- `Metrics` / `SpendSummary` (`track/src/lib/campaigns/build.ts`) ganham `landingPageViews` (null quando a cópia em
  cache não tem o campo).
- `getAdSpend` (`track/src/lib/campaigns/query.ts`) passa a devolver impressões, cliques no link e páginas
  carregadas, além do gasto, com as mesmas regras de conta escolhida, contas faltando e cópia pela metade.

### Etapa 3 · Card da Visão geral

- `track/src/lib/dashboard/overview.ts`: o `funnel` passa a vir da consulta da etapa 1, com as 6 etapas. Sai o
  cálculo de `outsideFunnel`.
- `track/src/components/charts/funnel.tsx`:
    - aceita N etapas, com uma subetiqueta opcional ("Pix ou cartão");
    - rampa ordinal de 6 tons nos tokens `--viz-fun-1..6` (`globals.css`, claro e escuro), validada com o validador
      da skill `dataviz`;
    - coluna do rótulo mais larga, para "Landing Page" caber em uma linha;
    - tooltip explicando quando uma etapa passa de 100%.
- `track/src/app/painel/page.tsx`: descrição nova, remoção do aviso "fora do funil" e o link "Ver funil completo →"
  com os filtros atuais (mesmo mecanismo do `keepFilters`).

### Etapa 4 · Aba Funil: menu, cards do topo e jornada completa

- `track/src/components/shell/nav-items.ts`: item "Funil" depois de "Visão geral" (ícone `FunnelIcon` do lucide),
  com `keepFilters: true` e `primary: false`.
- Nova `track/src/app/painel/funil/page.tsx`, na mesma estrutura de `videos/page.tsx`:
    - `PageHeader`;
    - `FiltersBar` com período, conta e afiliado;
    - `TestExcludedNote`;
    - `KpiCard` × 4;
    - `ChartCard` "Jornada completa" com "Ver tabela";
    - tudo atrás de `<Suspense>`, com leitura via `readAsUser()`.
- Novo componente da jornada em `track/src/components/charts/` (blocos, barras, % da etapa, etiquetas de perda,
  custo por pessoa). No celular a barra vai para a linha de baixo e o custo some, como no mockup.
- O bloco Anúncio e os custos usam o `getAdSpend` da etapa 2, com falha isolada: se a Meta não responder, o bloco
  mostra o aviso e o resto da aba carrega.

### Etapa 5 · Tempo entre etapas

- Na mesma função da etapa 1, ou numa consulta irmã: a primeira vez de cada pessoa em cada etapa do período, e a
  mediana dos pares em SQL (`percentile_cont(0.5)`).
- "Tempo na landing" = da primeira à última ação na landing de quem não concluiu o cadastro.
- Card com as 5 linhas do mockup, no formato `3min44s`.

### Etapa 6 · Funil por campanha

- Pessoas por campanha em cada etapa: a campanha vem das UTMs do evento, pelo ID (`name|ID`), com a mesma ordem da
  aba Campanhas (anúncio → conjunto → campanha via `meta_ad_objects`, `track/src/lib/dashboard/ad-account.ts` e
  `track/src/lib/campaigns/ad-objects.ts`).
- O gasto por campanha vem das linhas de insights já em cache (as mesmas da aba Campanhas), sem chamada nova.
- Tabela com "Ver tabela" e rolagem lateral no celular. Linha "Sem campanha" no fim.

### Etapa 7 · Documentação

- `docs/business-rules.md`:
    - nova regra da aba Funil (etapas, fontes, D1 a D4, afiliado, por campanha);
    - atualização do card "Funil" na regra da Visão geral e na regra única de renovações (o funil conta só vendas
      novas).
- `track/AGENTS.md`: só se surgir uma regra técnica nova que o código não deixe óbvia.

### Etapa 8 · Validação local

- Postgres local descartável com dados semeados que cubram:
    - as 16 etapas;
    - afiliado e conta;
    - visitante de teste;
    - venda sem visitante;
    - uma etapa acima de 100%.
- Conferir os números contra uma contagem feita direto no banco local.
- Capturas no computador e no celular (skill `ui-screenshot-validation`), comparadas com os mockups aprovados:
    - card da Visão geral e aba Funil;
    - tema escuro e claro;
    - com e sem filtro de afiliado;
    - Meta fora do ar.
- Montar e rodar a imagem Docker do track localmente.

## Pendente, por conta do usuário

Publicar e conferir em produção. Esta versão não tem migration.

## Validação local feita (11/12/2026)

- Postgres descartável com dados semeados: todas as etapas bateram com a contagem direta no banco; o visitante de
  teste ficou de fora; com o filtro de afiliado, a Landing Page passou de 100% do Play no card e o bloco Anúncio
  mostrou "—".
- Capturas no computador e no celular, tema escuro e claro, com e sem afiliado, e com a Meta fora do ar (falha
  simulada só no ambiente local): os números do track continuam e o aviso aparece.
- Imagem Docker do track montada e rodada localmente: saudável, aba Funil igual à do ambiente de desenvolvimento.
- Visto à parte, sem relação com esta versão: no tema claro, o botão de tema gera um aviso de hidratação no
  console de desenvolvimento (rótulo "Mudar para tema escuro/claro").
