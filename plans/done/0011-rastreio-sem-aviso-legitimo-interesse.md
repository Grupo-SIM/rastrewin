# 0011 · Rastreio sem aviso de cookies (legítimo interesse)

Status: **código concluído, modo desligado** (07/12/2026). Aprovado pelo usuário em 07/12 com D1 e D2 recomendados.
Pendente: validação jurídica e a troca da página da política no dia de ligar (pendências, item 17).

## Objetivo

Tirar o aviso de cookies que abre sozinho na VSL e na landing e rastrear todo visitante que não recusou: painel
(TrackSIM), Meta (Pixel e API de Conversões) e Google (GA4). A base legal deixa de ser o consentimento e passa a ser
o **legítimo interesse** (LGPD art. 7º, IX e art. 10). A recusa continua possível a qualquer momento pelo link
"Preferências de cookies" do rodapé.

**Por quê:**

- O aviso bloqueia a parte de baixo da tela no celular. Esconde o play e o botão da VSL (incidente de 07/12) e
  as visitas de quem não responde não chegam a ninguém.
- Desde 04/12, só cerca de 31% dos cliques no anúncio viram visita no painel.

## Fora do escopo

- A barra fixa do botão da VSL (descartada em 07/12). Sem o aviso, o botão continua logo abaixo do vídeo e
  aparece ao rolar a tela.
- Enviar à Meta ou ao GA4 vendas antigas marcadas "Sem consentimento". Ver a decisão D3.

## Antes de ligar: validação jurídica (com o usuário)

O código é publicado com a chave **desligada**: o comportamento continua igual ao de hoje até alguém ligá-la no
painel. Antes de ligar:

1. Um advogado valida a base legal, o texto novo da política e a recusa pelo rodapé (D1).
2. A política nova é publicada junto com a troca da chave (as versões precisam bater, como hoje).

Isso inclui a revisão do cookie do afiliado, que já estava pendente.

## Decisões (recomendação marcada)

- **D1. Como a pessoa recusa.**
    - **(recomendado)** Só o link "Preferências de cookies" do rodapé, que já existe nos dois sites. Ele abre o cartão
      com a chave "Marketing e medição" já ligada, para desligar.
    - Alternativa: o mesmo link e mais uma linha discreta na primeira visita, sem botões e sem cobrir a página.
      Exemplo: "Usamos cookies para medir e melhorar anúncios. Preferências". Some ao rolar.
- **D2. Venda sem visitante ligado** (comprou sem o script ter rodado, por exemplo com bloqueador).
    - **(recomendado)** Enviar à Meta e ao GA4 também, com os dados do checkout (e-mail e telefone em hash, como hoje).
      Só não envia quem recusou, porque o cadastro manda a recusa (`tracking.consent = rejected`), e o modo teste.
    - Alternativa: enviar só quando a venda tiver um visitante ligado que não recusou.
- **D3. Vendas antigas "Sem consentimento".**
    - **(recomendado)** Não enviar. Foram coletadas sob a regra do consentimento.
- **D4. Quem já recusou** (cookie `_trck_consent` com `m: false`). A recusa continua valendo pelo prazo dela, 365 dias.
  Não há o que decidir: é obrigatório.

## O que muda

### 1. Painel: chave "Modo de privacidade" (track)

- Configurações › Privacidade ganha a escolha:
    - "Pedir consentimento (aviso)": o modo de hoje, que é o padrão;
    - "Sem aviso (legítimo interesse)".
- Fica gravada em `settings` numa coluna nova (`privacy_mode`, **migration 0018**) e vai ao `t.js` por
  `/api/config/public` (`consent.mode`).
- Trocar a chave pede a versão nova da política (o mesmo cuidado de hoje com a versão do texto).
- Desligar a chave volta tudo ao modo de hoje: o aviso reaparece para quem não escolheu. Não precisa publicar código.
- Arquivos: `src/db/schema/app.ts`, `drizzle/0018_*.sql`, `src/lib/tracking/runtime-config.ts`,
  `src/app/api/config/public/route.ts`, `src/components/config/privacy-form.tsx`, `src/app/painel/config/actions.ts`.

### 2. Script de rastreio `t.js` (track, `src/tracker/trck.ts` e depois `bun run tracker:build`)

- **Modo "sem aviso":**
    - sem recusa guardada, `start()` roda logo ao carregar (visitante, Pixel, gtag, identify, PageView), sem
      abrir o aviso;
    - a versão do texto deixa de pedir escolha de novo nesse modo.
- **Continua igual:**
    - `allowed()` relê o cookie antes de cada envio, e a recusa vale na hora em todas as abas;
    - recusar continua revogando (apaga `_trck`, `_fbp`, `_fbc`, `_ga*`, avisa o servidor e recarrega);
    - `trck('consent', 'open')` abre as preferências pelo rodapé.
- **Base legal nos envios:** cada envio leva a base (`basis: "consent"` ou `"legitimate_interest"`), para o
  servidor registrar qual valeu.
- **Modo "pedir consentimento":** nada muda.

### 3. Servidor do track

- `identify` e `event` passam a gravar a base no visitante: coluna nova `visitors.marketing_basis`, na mesma
  migration 0018. Continua valendo: quem recusou não é gravado.
    - **Por que guardar a base:** se a ANPD pedir, dá para mostrar sob qual base cada visitante foi tratado.
- `/api/consent` continua registrando as escolhas feitas no cartão (recusas pelo rodapé e aceites).
- **Vendas (`src/lib/sales/process.ts`, `deliver.ts`, `add-payment-info.ts`):** no modo "sem aviso", a venda vai à
  Meta e ao GA4 quando o visitante ligado não recusou e o cadastro não trouxe recusa. Sem visitante ligado, segue a
  D2. A revogação posterior continua impedindo o envio (`revoked.ts`).
- **GA4 (Measurement Protocol):**
    - para vendas sob legítimo interesse, sem o campo `consent: GRANTED`, porque ele declara um consentimento que
      não existiu;
    - com consentimento, continua como hoje.
- **Painel:**
    - Faturamento troca "Sem consentimento" por "Recusou o rastreio" ou "Sem visitante", conforme o caso;
    - a jornada mostra a base do visitante.

### 4. Sites (frontend e vsl)

- **`lib/persist-cookies.ts`**, cópias idênticas nos dois:
    - hoje o id do visitante só é reemitido no Safari com aceite;
    - passa a ser reemitido quando não houver recusa (com o modo "sem aviso", não existe cookie de aceite).
- **Landing:** o cadastro já manda `consent: rejected` só para recusa explícita. Nada muda.
- **VSL:** `forward-origin.ts` já leva a origem do anúncio para quem não recusou, e `trackingOn()` já segue o `t.js`.
  Nada muda.

### 5. Política de privacidade e textos (frontend, `app/privacidade/page.tsx`)

- **Base legal de "marketing e medição":** passa a ser legítimo interesse. Entra um resumo do teste de
  balanceamento: finalidade, necessidade, expectativa do visitante e salvaguardas.
- **O que vai à Meta e ao Google:** igual a hoje.
- **Como recusar:** pelo link "Preferências de cookies" do rodapé, com efeito imediato.
- **Direitos do titular:** iguais a hoje.
- **Textos do cartão de preferências** (Configurações › Privacidade, editáveis): passam a explicar que o rastreio já
  está ligado e como desligar.
- Nova versão da política e do texto (as duas precisam bater).

### 6. Documentação

- **`docs/business-rules.md`** (seção Privacy, LGPD), **`track/docs/lgpd.md`** e **`docs/pendencias.md`**:
  atualizados no commit de cada etapa.
- **`track/AGENTS.md` e `vsl/AGENTS.md`** descrevem a regra "nada antes do aceite". São arquivos de instrução
  e só mudam se o usuário pedir.

## Efeitos esperados

- **Painel:** visitas, plays e funil sobem bastante no dia em que a chave for ligada. Os números de antes e de depois
  não são comparáveis.
- **Meta:** mais eventos e públicos maiores, com sinal melhor para otimizar a campanha.
- **Quem recusa:** continua sem rastreio. Quem já tinha recusado também.

## Riscos

| Risco                                        | Como fica coberto                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Questionamento legal (ANPD, Procon, titular) | Validação jurídica antes de ligar, base registrada por visitante, recusa pelo rodapé, chave para voltar ao aviso sem publicar código |
| Erro no `t.js` parar todo o rastreio         | Mudança isolada no modo novo; o modo de hoje fica intacto e é o padrão; testes nos dois modos antes do commit                        |
| Recusa não respeitada                        | Testes de recusa, revogação e recusa em outra aba nos dois modos; `allowed()` não muda                                               |
| Venda enviada sem permitir                   | Testes de venda: com recusa no cadastro, com revogação, sem visitante (D2) e modo teste                                              |

## Validação (antes de cada commit)

- **track:**
    - testes unitários existentes (`bun run test`), com casos novos para `persist-cookies`, a base da venda e o GA4
      sem `consent`;
    - `test:rls` e a migration 0018 num Postgres descartável.
- **vsl:** Vitest, incluindo o teste que confere as cópias idênticas de `persist-cookies`.
- **Navegador, iPhone e Android simulados**, nos dois modos e em sites locais:
    - primeira visita sem aviso e com eventos;
    - recusa pelo rodapé (para na hora e apaga os cookies);
    - recusa antiga respeitada;
    - VSL até o botão;
    - cadastro com e sem recusa;
    - modo teste.
- **Imagens Docker** do track, do frontend e da vsl montadas e rodadas localmente antes de qualquer push.

## Etapas

1. ✅ Chave no painel e migration 0018 (track), ainda sem efeito no `t.js`.
2. ✅ `t.js` no modo "sem aviso" e base nos envios; servidor gravando a base.
3. ✅ Vendas e GA4 pela nova regra (D2 e D3); textos do Faturamento e da jornada.
4. ✅ `persist-cookies` nos dois sites (`keep=id-li`).
5. ✅ Política de privacidade nova e textos do cartão, **como rascunho** em
   [docs/politica-legitimo-interesse-rascunho.md](../../docs/politica-legitimo-interesse-rascunho.md).
6. ✅ Documentação.

Cada etapa é um commit. Push só quando o usuário pedir.

## Como ficou (diferenças do desenho acima)

- **Etapa 5 não muda a página da política.** Publicar o texto novo antes de ligar o modo faria a política descrever
  um modo que não está ligado. O texto ficou como rascunho para o advogado, e a página muda na publicação em que o
  modo for ligado. Os textos do cartão já são editáveis no painel, então também ficam para esse dia, sem código.
- **`visitors.consent_marketing`** passou a significar "rastreio permitido" (aceite, ou legítimo interesse sem
  recusa). A base fica em `visitors.marketing_basis`. Com isso, as regras de envio que já liam essa coluna (eventos,
  AddPaymentInfo, revogação, enriquecimento pelo webhook) seguem valendo nos dois modos sem mudança.
- **Servidor confere o modo:** envio com `basis: legitimate_interest` é ignorado quando o painel está no modo com
  aviso. Envio sem `basis` (t.js antigo em cache) conta como consentimento, porque esse t.js só envia com aceite.
- **Faturamento:** "Sem consentimento" virou três motivos: "Recusou o rastreio", "Sem visitante" e "Sem
  consentimento" (visitante ligado que nunca aceitou). No modo com aviso, a venda de quem deixou o aviso sem resposta
  passa a aparecer como "Sem visitante".
- **Exclusão do titular** também barra o envio da venda sem visitante (a lápide de 30 dias grava a venda sem dados).

## Validação feita (07/12/2026)

- Testes unitários do track (234) e Vitest da `persist-cookies` (8), com casos novos.
- Migration 0018 e `test:rls` (35/35) num Postgres 15 descartável; `app_reader` lê as colunas novas.
- Navegador, Android (Pixel 7) e iPhone 13 simulados, track e página locais:
    - modo sem aviso: primeira visita sem aviso e com visitante (`legitimate_interest`) e PageView; rodapé abre com
      a chave ligada; recusa apaga o cookie, registra a revogação e para os envios; recusa antiga (versão 1) é
      respeitada; aceite pelo rodapé muda a base para consentimento;
    - modo com aviso: aviso aparece, nada antes do aceite, aceite rastreia com consentimento;
    - servidor: `legitimate_interest` no modo com aviso é ignorado; base inválida dá 400.
- Webhook assinado local, nos dois modos: sem visitante, visitante que aceitou, visitante sob legítimo interesse,
  visitante que recusou, recusa no cadastro, revogação depois da compra e visitante de antes do aviso.
- Pendente: imagens Docker do track, do frontend e da vsl montadas localmente antes de qualquer push.
