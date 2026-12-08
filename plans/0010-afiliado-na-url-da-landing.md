# Plano 0010: afiliado na URL da landing (público por afiliado no pixel atual)

## Contexto

O objetivo é separar na Meta quem entrou pelo link de cada afiliado, sem trocar o pixel atual (2115421989106027). O primeiro uso é excluir da conta B os visitantes identificados do afiliado A.

### Diagnóstico conferido em 04/12 (prints do painel + Meta, só leitura)

- **O anúncio leva à VSL com o afiliado.** O anúncio V01 (`120256937047160226`) leva a `https://vsl.rastrewin.com/?aff=UTW0r9sz`, e as UTMs vêm dos `url_tags` do anúncio.
- **O comprador não aceitou o banner na VSL.** É a venda `335a9058`, de 02/12, visitante `zh6j6n5h2aux4yf1`. Os 20 eventos dele estão todos em rastrewin.com, ele tem 0 plays de vídeo, e `_fbc`, `_fbp` e o client_id do GA nasceram às 11:38:32, no PageView da landing. Era o período da barra fina, de 01 a 04/12.
- **O afiliado chegou ao TrackSIM, mas não à Meta.**
    - Na VSL, o `t.js` gravou `_trck_aff`, que é cookie necessário.
    - O botão levou UTMs e fbclid, mas não o `aff` (`vsl/src/lib/forward-origin.ts`, `ORIGIN_KEYS`).
    - Na landing, o código chegou ao TrackSIM pelo cookie (`affiliate` e `tracking.aff` no webhook).
    - Mas PageView e Purchase foram à Meta com `event_source_url` em rastrewin.com sem `aff` (Purchase com `events_received: 1`).
- **O PageView também chegou à Meta:** `events_received: 1`, `event_id 84e2b335…`.
- **Tamanho da falha:** de 27/11 a 04/12, com o filtro Leonardo Coelho (UTW0r9sz), foram 86 usuários únicos, 85 deles com evento na VSL e 29 em rastrewin.com. No máximo 1 pessoa (cerca de 1%) aceitou só fora da VSL: o comprador de 02/12. A outra compra do período veio de quem aceitou na VSL.
- **Os anúncios com afiliado levam todos ao mesmo link:** são 6 criativos da CA #002 (V01 e V03 "- aff" de 27/11 e os de 01/12), todos com `https://vsl.rastrewin.com/?aff=UTW0r9sz`. Os criativos antigos de 27/11, com `utm_source=whatsapp`, não têm `aff`.
- **Conclusão:**
    - Quem aceita na VSL já manda o PageView com `?aff=` na URL, então a regra "URL contém `aff=UTW0r9sz`" já pega cerca de 99% dos visitantes identificados de A.
    - Quem só aceita na landing fica sem `aff` em todos os eventos. Foi pouca gente, mas foi um comprador.
    - A frase do pedido original ("a regra URL não pega os eventos do servidor") estava errada: o problema era o lugar do aceite.

### Decisão do usuário (04/12)

Fazer primeiro só o repasse do `aff` no botão da VSL e validar o público por URL. O AffiliateLanding fica para depois, e só se a Meta permitir filtrar pelo parâmetro `affiliate_id`. A Meta já descartou parâmetros personalizados neste projeto: `payment_method`, `percent` e `reason`.

## Mudança

**`vsl/src/lib/forward-origin.ts`**

O link do botão passa a levar `aff` com a mesma regra das UTMs:

- vem da URL da VSL, nunca do cookie, então nunca é o código de um clique antigo;
- só entra se casar com `^[A-Za-z0-9_-]{3,40}$`, a mesma regra do `t.js` e do servidor;
- não sobrescreve um `aff` que o destino já tenha;
- não vai com recusa no banner, porque `ctaHref` continua devolvendo o destino puro.

Efeito na landing:

- O `t.js` lê o `?aff=` e grava o mesmo código no cookie, que já existe.
- Depois do aceite, PageView e os demais eventos da página levam `aff=<código>` na URL, pelo Pixel e pela CAPI.
- A primeira página com aceite (`landing_url`) também leva o código, então o `event_source_url` do Purchase também passa a ter `aff`.
- Nada muda em comissão, atribuição, Purchase nem no cookie `_trck_aff`.

**Outros arquivos**

- Testes em `vsl/src/lib/forward-origin.test.ts`:
    - `aff` válido é repassado;
    - `aff` inválido ou vazio não entra;
    - com recusa, nada vai;
    - um `aff` já presente no destino não é trocado;
    - a ordem fica junto com as UTMs.
- Docs no mesmo commit:
    - comentário do topo de `forward-origin.ts`;
    - `vsl/AGENTS.md`, que hoje diz "o botão continua com link limpo";
    - `docs/business-rules.md`, na parte de Affiliates e da origem repassada pela VSL.
- Novo plano `plans/0010-afiliado-na-url-da-landing.md`, com o progresso.

**Fluxo:** worktree (`task-worktree`), commit `feat(vsl)` com co-autoria do Claude e sem push. Antes de integrar, construir e rodar localmente a imagem Docker da VSL.

## Homologação

### Etapa 1: captura interna, local e isolada

Ambiente:

- VSL, frontend e track locais.
- Playwright com `--disable-blink-features=AutomationControlled` (senão o servidor ignora as visitas).
- Antes: snapshot de `settings` e das contas do banco local, e GA4 desligado. Depois: restaurar tudo.

Cenários com o link de A, cada um com o resultado esperado:

1. **Banner sem resposta na VSL e aceite só na landing** (o caso do diagnóstico): o link do botão tem `aff=UTW0r9sz`, e o PageView da landing sai com esse `aff` na URL.
2. **Aceite na VSL:** o PageView da VSL sai com `aff` na URL, e o da landing também.
3. **Recusa na VSL:** o botão vai sem nada, e nenhum evento sai.
4. **Link sem `aff`:** o botão vai sem `aff`.
5. **`aff` inválido:** não é repassado.
6. **Recarga:** o código continua o mesmo, nunca o de outro afiliado.
7. **`?rw_teste=1`:** o evento fica gravado como teste e nada vai à Meta.

Evidência de cada cenário:

- o `href` do botão;
- a linha do `events_log` (`event_source_url`, `affiliate_code`, `response_meta`);
- o request do Pixel capturado.

**O afiliado B entra quando você tiver o link oficial e souber qual é a conta B.** O código de B só precisa passar no formato, sem precisar ter venda.

### Etapa 2: chegada na Meta

- Mesmo ambiente local, pixel atual, sem `rw_teste`, com o `test_event_code` ligado só no track local. Ligar em produção afetaria todos os eventos da campanha.
- Mostrar no Gerenciador de Eventos ("Eventos de teste") o PageView da landing com `aff=UTW0r9sz` na URL, mais `event_id`, pixel e a resposta.
- Limite: pelo comentário do código (`connection-tests.ts`), a Meta não descarta eventos com o código de teste. O navegador do teste entra no público. O efeito é desprezível.

### Etapa 3: público por código

- Para A, já existem eventos reais com `aff=UTW0r9sz` na URL (os PageViews da VSL de 85 pessoas). O público de A pode ser criado e conferido já, sem esperar o código novo. O repasse só acrescenta quem aceita na landing.
- A proposta é um público de site "URL contém `aff=<código>`", 30 dias, um por afiliado.
- Ele é criado na conta que vai usar a exclusão, sem ligar a nenhum conjunto, e só com o seu ok.
- Antes de criar:
    - conferir que essa conta tem acesso ao pixel. Hoje ele é do Business 932756727520120 e está compartilhado com a CA #002;
    - conferir que nenhum código é o começo do outro e que A e B não diferem só em maiúsculas, porque a regra "contém" ignora maiúsculas.
- Limite: a Meta mostra 20 como tamanho mínimo (os 7 públicos da CA #002 estão assim), então poucas visitas de teste não provam que o público enche. A prova é a regra aceita e os eventos com `aff` na URL no Gerenciador de Eventos.

## Parte 2: proposta de divisão das contas (sem aplicar nada)

O objetivo do usuário é ter afiliado A na conta A, B na conta B, C na conta C, sem que as contas disputem as mesmas pessoas. A Meta avisa ([understand auction overlap](https://www.facebook.com/business/help/537699989762051)) que contas reconhecidas como do mesmo anunciante entram em sobreposição no leilão: só um anúncio do anunciante concorre. As contas usam o mesmo produto, o mesmo site, o mesmo pixel e provavelmente a mesma Página, então isso é provável.

Decisão do usuário (04/12): repasse + proposta de divisão por região.

1. **Levantamento (só leitura):**
    - CA #002 por região (estado), na Meta: gasto, alcance, CPM, cliques, resultados. Via `ads_get_ad_entities` com breakdown `region`, de 28/11 até hoje.
    - Aba Geo do painel: visitantes, cadastros e vendas por UF. O usuário manda o print, porque eu não acesso o banco de produção.
2. **Proposta escrita:**
    - Grupos de estados sem repetição, um por conta, equilibrados por público e custo. Considera que as 2 vendas da CA #002 vieram do Acre.
    - Complemento: excluir, em cada conta, quem viu os vídeos ou interagiu com os anúncios das outras contas. Só vale se cada conta usar vídeos próprios.
    - O público por afiliado (Parte 1) entra como terceira camada.
3. **Teste para medir se várias contas compensam:**
    - A e B com regiões separadas, contra a referência de uma conta só com a mesma verba.
    - Métricas: custo por venda, alcance somado, CPM e o aviso de sobreposição de leilão na Meta (pontuação de oportunidade).
    - Também: duração mínima e o critério para seguir ou consolidar.

Nada é criado nem alterado nas contas. As campanhas atuais ficam como estão: a decisão registrada é não mexer na campanha de 02/12 até a análise de ~08/12. A proposta é entregue para aprovação, conforme a regra de gestor de tráfego: propor primeiro e criar pausado só depois do ok.

## Pendente com você

- Link oficial do afiliado B e qual é a conta B (e C, se houver), com quantas contas vão rodar.
- Print da aba Geo do painel, com o período de 27/11 até hoje.

## Fora do escopo

- AffiliateLanding, por enquanto.
- Aplicar a exclusão na conta B, aplicar a divisão por região ou criar qualquer campanha ou público sem aprovação.
- Qualquer mudança em campanha, Purchase, comissão ou atribuição.

## Progresso

- [x] Diagnóstico conferido (prints do painel e Meta, 04/12)
- [x] Repasse do `aff` no botão da VSL + testes (`vsl/src/lib/forward-origin.ts`)
- [x] Docs (`vsl/AGENTS.md`, `docs/business-rules.md`)
- [x] Imagem Docker da VSL construída e rodada localmente (botão conferido nos cenários 1–7 com Playwright, sem tráfego externo)
- [x] Homologação local, etapas 1 e 2 com A (04/12). B fica para quando houver o link.
    - Ambiente: track local descartável, com banco próprio e chaves geradas na hora. O pixel foi cadastrado pelo usuário.
      VSL e landing rodaram das imagens Docker do commit 735bb6b. O Playwright apontou os domínios reais para essas cópias locais.
      O Pixel do navegador foi capturado e bloqueado. Tudo foi apagado no fim, inclusive o token.
    - Etapa 1, os 7 cenários:
        - Aceite só na landing: o PageView da landing leva `aff=UTW0r9sz` na URL.
        - Aceite na VSL: VSL e landing levam `aff`.
        - Recusa: nada é enviado e o link vai puro.
        - Link sem `aff` ou com `aff` inválido: nada passa adiante.
        - Recarga: mantém o mesmo código.
        - `rw_teste=1`: nada vai à Meta.
        - O `affiliate_code` e o `event_source_url` saíram certos no `events_log`.
        - A CAPI e o Pixel usaram o mesmo `event_id` e a mesma URL.
    - Etapa 2: 4 eventos chegaram à aba "Eventos de teste" pelo servidor, com `events_received: 1` e IDs iguais aos do banco.
      São estes: PageView da landing `b9ac8705…` (aceite só na landing), PageView `fb728d3c…`, CTAClick `7564edab…` e PageView `cb33657c…`.
      O TEST45969 só funcionou com a aba aberta no canal "Site".
    - Limite: a aba de teste e a estatística por URL do pixel mostram só domínio e caminho, para todos os eventos, inclusive os reais.
      Portanto não provam se a regra de público enxerga o `?aff=`. A prova fica para a etapa 3.
- [x] Prova de que a regra "URL contém `aff=`" encontra os eventos (04/12)
    - O usuário criou na CA #002 a conversão personalizada 1684190266723573 (`PageView` e URL contém `aff=UTW0r9sz`). Nenhuma campanha a usa.
    - Primeiro evento às 22:49:52 de Brasília, 7 minutos depois de criada, com tráfego real (o ambiente de teste já estava desligado).
    - Conclusão: a Meta guarda a query string, e a regra por URL enxerga o código. As telas é que mostram só domínio e caminho.
- [ ] Público por código (etapa 3), com aprovação, quando a conta que vai usar a exclusão existir
- Parte 2 (divisão das contas por região): descartada pelo usuário em 08/12. Todas as contas rodam no Brasil
  inteiro, e a separação entre contas fica com os públicos por afiliado.
