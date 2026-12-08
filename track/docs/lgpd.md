# LGPD no rastreamento — o que existe e o que personalizar

Este guia é a **base** de conformidade com a LGPD (Lei 13.709/2018) do rastreamento da Rastrewin: track, `t.js`, rastrewin.com e VSL. Ele descreve o que o sistema faz e marca com **PERSONALIZAR** o que você precisa ajustar ao seu produto e ao seu público.

> **Revisão jurídica (registrada em 20/11/2026):** o advogado aprovou sem mudanças a política de privacidade, os termos de uso, os textos do banner e os e-mails do sistema. O encarregado fica só como canal de e-mail (`contatosimintermediacoes@gmail.com`), sem nome de pessoa, por orientação dele. Mudou algum desses textos ou o uso dos dados? Passe pelo jurídico de novo.

## 1. Consentimento (banner de cookies)

### Como funciona

- O `t.js` mostra um banner em todos os sites que o carregam (VSL e rastrewin.com).
- Opções:
    - **Recusar** e **Aceitar todos**, com o mesmo destaque, já na primeira tela;
    - **Preferências**, com duas categorias:
        - **Necessários:** o cookie que guarda a escolha e o cookie do afiliado (`_trck_aff`, abaixo). Não identificam a pessoa e não podem ser desligados.
        - **Marketing e medição:** identificador do visitante, origem da visita (UTMs e clique no anúncio), páginas e eventos, progresso do vídeo, Pixel da Meta e Google Analytics.
- **Antes do aceite, nada de marketing ou medição roda** (a única exceção é o cookie necessário `_trck_aff`, descrito abaixo):
    - nenhum cookie `_trck`, `_fbp` ou `_fbc`, e nenhuma UTM é guardada;
    - o Pixel e o GA4 não são carregados;
    - o track não recebe evento nenhum.
    - Comandos `trck(...)` do site feitos antes do aceite são descartados (não ficam em fila).
    - **Origem do anúncio entre a VSL e o rastrewin.com:** o botão da VSL leva as UTMs e o `fbclid` da visita **só na URL** (nada é gravado). No rastrewin.com, o `t.js` lê a URL só depois do aceite. Por isso quem deixou o banner sem resposta na VSL e aceita no rastrewin.com não perde a origem, e quem recusou não leva a origem adiante: com o cookie da escolha marcando recusa, o botão abre o rastrewin.com sem esses parâmetros.
- **Recusou:** continua assim. A compra dessa pessoa entra no Faturamento, mas **não** vai à Meta nem ao GA4. A coluna Envio mostra "Recusou o rastreio".
    - A recusa **da visita do cadastro** vale mais que um aceite antigo: o site informa a escolha no cadastro, o backend a repassa com a venda, e o track não liga a compra a nenhum visitante (nem pelo e-mail, nem por um telefone compartilhado, nem por outro aparelho que tenha aceitado).
    - **Banner sem resposta:** nenhum evento sai do navegador (nem Pixel, nem API de Conversões). A compra segue a regra do aceite já existente: se aquele e-mail se cadastrou antes **aceitando** o banner (em outra visita ou aparelho), o backend mantém o rastreamento daquele cadastro e a compra vai à Meta com aquele aceite. Sem aceite anterior, a compra fica sem envio ("Sem visitante", porque antes do aceite não existe visitante). A recusa explícita, ao contrário, sempre vale mais que o aceite antigo.
    - No Faturamento, essa venda mostra **"Banner recusado"** ao lado do status. Quem deixou o banner sem resposta não ganha esse rótulo: só a coluna Envio mostra "Sem visitante".
- **Mudou de ideia:** o link "Preferências de cookies" no rodapé reabre o banner.
    - Quem tinha aceitado e agora recusa tem a escolha registrada como **revogação**.
    - Os cookies de marketing do navegador são apagados, e os identificadores da Meta e do Google daquele visitante são apagados no track.
    - As URLs que o track guardou dessa pessoa (página de entrada e páginas dos eventos) perdem a parte depois do `?` e do `#`, onde ficam o `fbclid`, o `gclid` e as UTMs. Fica só o endereço da página, que é o que as abas Páginas e Jornada mostram.
- **Prova do consentimento** (LGPD art. 8º): cada escolha fica na tabela `consent_records` com:
    - um id aleatório da escolha;
    - a ação (aceite, recusa, personalizada ou revogação);
    - a **versão do texto**, o site e a página (sem parâmetros).
    - Não guarda IP nem navegador.
    - O painel mostra os totais dos últimos 30 dias em Configurações › Privacidade.

### Modo sem aviso (legítimo interesse, plano 0011)

- **Onde:** Painel do track › Configurações › Privacidade › card "Modo de privacidade". O padrão é "Com aviso
  (consentimento)", que é tudo o que está descrito acima. O outro modo é "Sem aviso (legítimo interesse)".
- **Status:** **ligado em produção desde 07/12/2026**, com a versão do texto 2 e os textos do cartão do
  [rascunho aprovado pelo advogado](../../docs/politica-legitimo-interesse-rascunho.md). Os números do painel de antes
  e de depois de uma troca não são comparáveis (visitas e plays sobem sem o aviso e caem com ele).
- **O que muda com ele ligado:**
    - não há aviso; o `t.js` rastreia ao carregar a página quem não recusou;
    - a recusa é pelo link "Preferências de cookies" do rodapé, que abre o cartão com "Marketing e medição" ligado;
    - a recusa e a revogação funcionam como no outro modo (na hora, em todas as abas, apagando os cookies);
    - quem já tinha recusado continua recusado até a escolha vencer (1 ano), em qualquer versão do texto;
    - cada envio leva a base legal, e o visitante guarda a última (`visitors.marketing_basis`; a jornada mostra
      "Base legal"). Aceitar pelo rodapé muda a base para consentimento;
    - a venda vai à Meta e ao GA4 com visitante que não recusou e também sem visitante (decisão D2), com os dados do
      checkout em hash. Recusa no cadastro, revogação, exclusão do titular e modo teste continuam barrando;
    - o GA4 só recebe `consent: GRANTED` quando a pessoa aceitou o aviso;
    - vendas antigas que não foram enviadas continuam sem envio (decisão D3).

### Trocar o modo pelo botão (plano 0012)

- **Como:** botão "Trocar para o modo com aviso" (ou "sem aviso") no card "Modo de privacidade", com uma confirmação
  que diz o que muda. Só administradores trocam.
- **O que muda sozinho, em cerca de 1 minuto e sem deploy:**
    - o comportamento do `t.js` nos sites (aviso ou não; no modo com aviso, o track passa a ignorar envios de
      legítimo interesse);
    - a versão do texto, que sobe para a maior já usada + 1. No modo com aviso, isso faz o aviso aparecer de novo
      para todos, inclusive quem já tinha aceitado;
    - a política em rastrewin.com/privacidade, que mostra o texto aprovado do modo ligado, com "Versão N · em vigor
      desde <data>" e a seção "Versões anteriores";
    - os textos do cartão: cada modo tem os seus, guardados separados, e os do outro modo voltam quando ele é ligado.
- **Histórico:** cada troca fica registrada (`privacy_mode_changes`: modo, versão, quando e quem) e aparece no card
  como "Histórico de trocas". Trocar a versão à mão no formulário de textos também entra no histórico. As linhas sem
  "quem trocou" vêm de antes do histórico, com a data estimada pelos registros.
- **Política fora do ar do track:** se a página da política não conseguir ler o modo (`GET /api/privacy/policy`),
  ela mostra o texto do modo com aviso. O `t.js` também vem do track, então, com ele fora, nada é rastreado.
- **O que ainda exige o advogado:** o botão só alterna entre os dois textos já aprovados: o do modo com aviso (versão
  1, 20/11/2026) e o do modo sem aviso (versão 2, 07/12/2026). Mudar qualquer um deles, ou criar um terceiro, passa
  pelo advogado, pelo código (`frontend/app/privacidade/page.tsx` e `TEXT_APPROVED_AT` em
  `frontend/lib/privacy-policy.ts`) e por um deploy.

### Exceção: cookie necessário `_trck_aff` (afiliado)

- **O que é:** se a URL traz `?aff=CODIGO`, o `t.js` grava o cookie `_trck_aff` **mesmo sem aceite**:
    - só o código do afiliado, no formato `^[A-Za-z0-9_-]{3,40}$`, sem id de visitante, UTM ou dado pessoal;
    - domínio raiz (`.rastrewin.com`), 30 dias, último clique vence, `Secure`, `SameSite=Lax`.
- **Por que é necessário:** serve ao contrato de afiliação, ou seja, pagar a comissão devida a quem indicou a venda. Entra na categoria "Necessários" e não pode ser desligado.
- **O que ele não faz:**
    - sobrevive à recusa e à revogação (a revogação apaga só os cookies de marketing);
    - sem aceite, o código **não** vai ao track (`identify` e `event` continuam descartados), **nem** à Meta ou ao GA4;
    - ele só segue com o checkout para a SimIntPay, que paga a comissão, e o track o recebe de volta no evento da venda.
- **Com aceite:** o código também é gravado no visitante e nos eventos (`affiliate_code`), como as UTMs, para o painel filtrar e mostrar a origem.
- **Retenção:** o código do afiliado não é dado pessoal. Fica na venda, no evento e no visitante e segue a retenção de cada tabela; permanece nas vendas anonimizadas, como UTMs e valor.
- **Base legal e política:** é uma decisão jurídica, não técnica. **PERSONALIZAR:** valide com o jurídico antes de publicar; a política de privacidade (rastrewin.com/privacidade) precisa listar o cookie na tabela de cookies e a base legal.

### Prazo dos cookies no Safari (iPhone)

- O Safari limita a 7 dias (24 h em alguns cliques de anúncio) os cookies criados por script. Para o prazo da política valer lá, o rastrewin.com e a VSL têm a rota `/rw/cookies` (atributo `data-cookies` na tag do `t.js`), que **reemite os cookies que o navegador já tem**, com o mesmo valor.
- Nada novo é coletado nem guardado: o pedido vai só ao servidor do próprio site, sem corpo, e não grava em banco. O código do afiliado, sem aceite, continua **sem ir ao track**.
- Escolha do banner: 1 ano, contado da escolha. Visitante: 400 dias, só com aceite; a recusa o apaga. Afiliado: 30 dias do último clique, só na chegada.

#### Versão do texto do banner (pendente, não suba por conta do código)

- A versão **não é constante de código**: é o valor `settings.consent_version` (padrão `"1"`), editado em **Painel do track › Configurações › Privacidade**.
- A nova exceção muda **o que é coletado** (um cookie necessário), então a regra acima pede subir a versão, o que pergunta de novo a todos os visitantes. Isso é uma ação de produção: **fica por conta do dono do produto**, depois da validação jurídica e junto com a publicação da política atualizada.
- A versão do banner e a da política têm de bater (regra existente). Nenhuma versão foi alterada por esta mudança.

### Onde personalizar

| O quê                                                | Onde                                                                                                                                         | Observação                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Textos do banner (título, texto, botões, categorias) | Painel do track › Configurações › Privacidade                                                                                                | Mostra e salva os textos do modo ligado; cada modo guarda os seus. Campo vazio usa o padrão do código (`src/lib/privacy/consent-texts.ts`). **PERSONALIZAR** com a linguagem do seu público.                                                                                  |
| Link da política de privacidade                      | Mesmo lugar                                                                                                                                  | Use o endereço final da sua política.                                                                                                                                                                                                                                         |
| Versão do texto                                      | Mesmo lugar                                                                                                                                  | Sobe sozinha a cada troca de modo. À mão, só ao mudar **o que** é coletado ou **com quem** é compartilhado no modo com aviso: o banner aparece de novo para todo mundo. Correção de digitação não precisa.                                                                    |
| Visual do banner (cores, fonte, cantos)              | CSS do site: `#trck-consent { --trck-bg: …; --trck-fg: …; --trck-accent: …; --trck-accent-fg: …; --trck-font: …; --trck-radius: … }`         | Padrão neutro, com modo claro e escuro automáticos.                                                                                                                                                                                                                           |
| Validade da escolha                                  | `CONSENT_DAYS` em `src/tracker/trck.ts` (hoje 365 dias)                                                                                      | Depois disso a pessoa é perguntada de novo.                                                                                                                                                                                                                                   |
| Barra fina no celular (nenhum site usa)              | Atributo `data-banner="bar"` na tag do `t.js`; textos `summary` e `readMore` em `src/lib/privacy/consent-texts.ts` (não editáveis no painel) | Resumo + Recusar e Aceitar iguais; "Ler mais" abre o cartão completo. Trocou o texto principal no painel? Confira se o resumo ainda vale. O resumo foi aprovado pelo jurídico em 01/12/2026. A VSL usou de 01 a 04/12/2026 e voltou ao cartão completo: menos gente escolhia. |
| Banner próprio do site                               | Atributo `data-no-banner` na tag do `t.js` + `trck('consent', { marketing: true \| false })`                                                 | Para quem já usa outra ferramenta de consentimento.                                                                                                                                                                                                                           |
| Link "Preferências de cookies"                       | Rodapé de cada site: `trck('consent', 'open')`                                                                                               | Já está no rastrewin.com e na VSL. Coloque em qualquer site novo.                                                                                                                                                                                                             |

### Limites honestos

- Visitantes de **antes do banner** contam como "sem consentimento" até aceitarem: compras deles não vão à Meta/GA4. Os dados antigos continuam no banco e seguem a retenção (Parte 4).
- Páginas que nunca são rastreadas ficam em `data-skip` na tag do `t.js` (no rastrewin.com, `TRCK_SKIP` em `frontend/lib/track.ts`): a confirmação do pedido de privacidade, cujo link leva um token, o `/admin` e a área do cliente (`/dashboard`, `/login`, `/esqueci-senha`).
- Se o site carregar o Pixel ou a gtag por conta própria (`data-no-pixel`/`data-no-ga`), **o site** é quem precisa esperar o aceite para carregar. O `t.js` só avisa a Meta e o Google da escolha (`fbq('consent', …)`, Consent Mode do Google).
- Quem recusa deixa de ser medido. Os números do painel e das plataformas passam a contar só quem aceitou: é o efeito esperado do consentimento.

## 2. Direitos da pessoa: acesso e exclusão

### Como funciona

1. A pessoa abre **rastrewin.com/privacidade/solicitacao**, escolhe **Ver meus dados** ou **Excluir meus dados** e informa o email (o telefone é opcional).
2. O backend manda um **link de confirmação** para esse email:
    - vale por 30 minutos e só pode ser usado uma vez;
    - o token é guardado só como HMAC;
    - a resposta da tela é sempre a mesma, para não revelar quem é cliente;
    - há limite de pedidos por IP e por email (no máximo um link a cada 2 minutos e 5 por dia).
3. No link, a pessoa clica em **Confirmar pedido**. Só abrir o link não executa nada: programas de email costumam abrir links sozinhos para checar segurança.
4. **Acesso:** a página mostra e permite baixar em `.json`:
    - o cadastro (sem senha nem códigos);
    - a assinatura e os sorteios;
    - os identificadores de navegação, os eventos e os vídeos, com o código do afiliado pelo qual a pessoa chegou (`affiliate_code`), como as UTMs;
    - as compras, com o código e o nome do afiliado da venda (a comissão devida ao afiliado **não** entra: não é dado da pessoa), dizendo se foram enviadas à Meta e ao Google;
    - as escolhas de cookies.
5. **Exclusão:**
    - **No track:** apaga visitante, eventos e plays de vídeo. Anonimiza as compras: ficam pedido, valor, data, status, produto, campanha e afiliado (código, nome e comissão são dado comercial da venda, sem ligação com a pessoa depois do apagamento), sem identificar a pessoa. Apaga o conteúdo bruto do webhook e desliga a pessoa dos registros de consentimento (a prova continua, anônima).
    - **No backend:** anonimiza o cadastro (nome, email, CPF, telefone, cidade, PIX, origem da visita), apaga a senha e os códigos, encerra o acesso e apaga as participações em sorteios. Num sorteio que ela ganhou, o nome vira "Participante". Plano, data de pagamento e número do pedido ficam (obrigação fiscal).
    - **O próprio pedido** de exclusão perde o email e fica só como prova (data e contagens).
    - Por **30 dias**, uma venda que ainda estava a caminho para o mesmo email ou telefone chega já anonimizada. Depois disso, quem se cadastrar de novo é tratado como pessoa nova.
6. **GA4:** o painel do track (Configurações › Privacidade › Exclusões de dados) lista os `client_id` daquela pessoa no GA4.
    - Apague cada um em **GA4 › Explorar › Explorador de usuários › Excluir usuário**.
    - Depois clique em **Concluído no GA4**, e a lista é apagada do painel.

### Onde personalizar

| O quê                                                         | Onde                                                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Email de contato do encarregado (formulário)                  | `CONTACT_EMAIL` em `frontend/app/privacidade/solicitacao/page.tsx` (**PERSONALIZAR**; use o mesmo da política).         |
| Textos do formulário e da página de resultado                 | `frontend/app/privacidade/solicitacao/page.tsx` e `.../confirmar/page.tsx`                                              |
| Texto do email de confirmação                                 | `sendPrivacyConfirmation` em `backend/src/email/email.service.ts`                                                       |
| O que é apagado ou mantido no cadastro                        | `PrivacyService.erase` em `backend/src/privacy/privacy.service.ts` (hoje: anonimiza e mantém plano, pagamento e pedido) |
| O que é apagado ou mantido no tracking                        | `eraseSubject` em `track/src/lib/privacy/subject.ts`                                                                    |
| Validade do link, limites e por quanto tempo os pedidos ficam | constantes no topo de `privacy.service.ts` e `privacy.controller.ts`                                                    |

### Limites honestos

- **Meta:** não existe forma de apagar eventos que a Conversions API já recebeu. Eles foram enviados com email, telefone e nome em hash. A política avisa isso.
- **GA4:** a exclusão lá é **manual** (painel do track → Explorador de usuários do GA4). A página de resultado promete que isso é feito "nos próximos dias": **cumpra**, ou troque o texto.
- **Só o telefone:** sem email não há como confirmar a identidade automaticamente. O formulário manda a pessoa escrever ao encarregado, e o atendimento é manual.
- **Prazo legal:** a LGPD prevê resposta em até 15 dias para o acesso completo (art. 19). Pelo formulário a resposta é imediata. Pedidos por email ao encarregado seguem o prazo.
- **Correção de dados** (art. 18, III) não tem tela: hoje é pelo contato do encarregado (ou pela área do cliente, para quem tem conta).
- O limite por IP do backend usa o cabeçalho `X-Real-IP` do proxy. Se o proxy da API não enviar esse cabeçalho, todos os pedidos parecem vir do mesmo IP, e o limite fica coletivo.

## 3. Minimização: o que vai para a Meta e o Google

- **Meta (Conversions API):**
    - Eventos do site (navegação, cadastro, checkout, marcos do vídeo) e, pelo servidor, a geração do Pix ou o cartão recusado (`AddPaymentInfo`) e a compra (`Purchase`). Os dois do servidor seguem a mesma regra de aceite da compra.
    - Vão em **SHA-256**: email, telefone, nome, sobrenome, cidade, estado, país e o id do visitante (`external_id`).
    - Vão **sem hash**, porque a Meta exige assim: IP, navegador (user agent), `fbp` e `fbc`, que são identificadores da própria Meta.
    - Um teste automático (`src/lib/meta/capi.test.ts`) garante que nenhum email, telefone, nome ou cidade sai em claro.
- **Google (GA4):**
    - Os eventos do site vão pela gtag no navegador, e só depois do aceite.
    - A compra vai pelo Measurement Protocol com o `client_id` do próprio GA, a compra (pedido, valor, itens), o local aproximado (país, estado e cidade) e o tipo de aparelho. **Nenhum** email, telefone ou nome, nem em hash. Teste em `src/lib/ga4/mp.test.ts`.
- **Só com consentimento:** sem o aceite de marketing, nada vai a nenhuma das duas (seção 1).
- **No banco do track:**
    - O email do visitante fica em texto, para a busca no painel. Telefone e nome ficam só em hash.
    - O registro de consentimento não guarda IP nem navegador.
    - O link de origem (`referrer`) é guardado sem parâmetros.
- **No painel:** quem tem nível Colaborador vê nome, e-mail, telefone e IP de clientes **mascarados** (ex.: `m***@gmail.com`), sem o corpo bruto do webhook e sem busca por e-mail. Só o Administrador vê o dado completo. Detalhes em [usuarios.md](usuarios.md).

## 4. Retenção: por quanto tempo cada dado fica

A limpeza roda todo dia a partir das 03:15 (Brasília), dentro do app. O painel mostra a última execução e as contagens em Configurações › Geral › Manutenção e servidor.

| Dado                                                                     | Prazo                      | O que acontece                                                                          |
| ------------------------------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------- |
| Conteúdo enviado e recebido da Meta e do GA4 em cada evento              | 14 dias                    | apagado (o evento fica)                                                                 |
| IP e navegador dos eventos e dos visitantes                              | 90 dias                    | apagados                                                                                |
| O que foi enviado e recebido da Meta e do GA4 em cada venda (traz IP)    | 90 dias                    | apagado (a data de cada envio fica)                                                     |
| Corpo bruto do webhook de vendas (traz email, nome e telefone)           | 90 dias                    | apagado                                                                                 |
| Visitante sem atividade (email, hashes, ids da Meta e do Google, origem) | 13 meses                   | apagado; eventos e plays ficam ligados só a um id aleatório que não aponta para ninguém |
| Dados pessoais nas vendas (email, hashes, ids de marketing, cidade)      | 5 anos                     | anonimizados; valor, data, status, produto e campanha ficam                             |
| Prova de consentimento (cada escolha no banner)                          | 5 anos                     | apagada                                                                                 |
| Hash de quem pediu exclusão                                              | 30 dias                    | apagado (ficam data e contagens)                                                        |
| Pedidos de acesso e links não confirmados (backend)                      | 30 dias                    | apagados                                                                                |
| Sessões de login vencidas, cache de campanhas, histórico da limpeza      | 1 dia / 30 dias / 180 dias | apagados                                                                                |

**PERSONALIZAR:** os prazos ficam numa constante só, `RETENTION_DAYS` em `track/src/lib/maintenance/retention.ts`. Ao mudar um prazo, atualize a política de privacidade. Por que estes prazos:

- **90 dias de IP:** cobre a atribuição de compras (a Meta aceita até 7 dias) e investigações de fraude ou erro de integração.
- **13 meses de visitante:** cobre um ciclo anual de campanhas, como a Black Friday de um ano comparada com a do seguinte.
- **5 anos nas vendas:** prazo usual de guarda de registros fiscais e de defesa em processos. Confirme com o seu contador.
- **5 anos de prova de consentimento:** o controlador precisa provar o consentimento (art. 8º, §2º) pelo prazo em que pode ser cobrado.

Teste: `bun run test:retention` (Postgres descartável). Ele cria dados velhos e novos de cada tipo e confere que só os velhos são limpos.

## 5. Política de privacidade (revisada)

A página fica em **rastrewin.com/privacidade** (`frontend/app/privacidade/page.tsx`) e descreve o que o sistema faz de fato:

- dois textos aprovados, um por modo (plano 0012): a página mostra o do modo ligado no painel, lido do track a cada
  60 s, com a versão, a data em que ela entrou em vigor e a seção "Versões anteriores";
- dados coletados: no modo com aviso, a navegação só depois do aceite; no sem aviso, a menos que a pessoa recuse;
- bases legais: consentimento (modo com aviso) ou legítimo interesse (modo sem aviso) para marketing e medição;
- o que vai para a Meta e o Google, e como;
- tabela de cookies;
- tabela de prazos (seção 4 deste guia);
- direitos, com o formulário e os limites honestos (fiscal, Meta e GA4);
- transferência internacional;
- versão do texto (vem do track, não do código).

Os Termos de Uso (seção 5) foram alinhados: antes falavam em "informações anônimas".

## Checklist do que personalizar antes de publicar

| #   | O quê                                                  | Onde                                                                                                                                                                                             |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Razão social, CNPJ e endereço do controlador           | `CONTROLADOR` em `frontend/app/privacidade/page.tsx` (aparece na seção 1 quando preenchido)                                                                                                      |
| 2   | Encarregado (DPO): nome, se houver, e o email do canal | Feito: só o canal de e-mail, sem nome (orientação do jurídico, 20/11/2026). `ENCARREGADO` e `CONTACT_EMAIL` na política **e** `CONTACT_EMAIL` em `frontend/app/privacidade/solicitacao/page.tsx` |
| 3   | Versão e data da política                              | Vêm do track (troca de modo no painel). Ao mudar um dos textos aprovados: `TEXT_APPROVED_AT` em `frontend/lib/privacy-policy.ts`                                                                 |
| 4   | Link da política no banner                             | Painel do track › Configurações › Privacidade › `https://rastrewin.com/privacidade`                                                                                                              |
| 5   | Textos do banner                                       | Mesmo lugar (vazio = padrão)                                                                                                                                                                     |
| 6   | Visual do banner                                       | CSS do site (`#trck-consent { --trck-… }`)                                                                                                                                                       |
| 7   | Prazos de retenção (e a tabela da política)            | `RETENTION_DAYS` em `track/src/lib/maintenance/retention.ts` **e** seção 7 da política                                                                                                           |
| 8   | Prazo de 5 anos das vendas                             | Confirmar com o contador                                                                                                                                                                         |
| 9   | Promessa de apagar no GA4 "em até 15 dias"             | Cumprir pelo painel (Exclusões de dados) ou mudar o texto (política seção 10 e página de confirmação)                                                                                            |
| 10  | Lista de provedores e países                           | Política, seções 4 e 12                                                                                                                                                                          |
| 11  | Revisão jurídica do texto todo                         | Feito em 20/11/2026: aprovados sem mudanças. Política, Termos, banner e emails                                                                                                                   |

## Ordem para publicar

1. Aplicar no banco de produção do track as migrations `0010_consent`, `0011_privacy_erasures` e `0012_retention_lgpd` (`docker compose --profile tools run --rm migrate`). Sem elas, o track novo quebra.
2. Publicar o track. A partir daí, o banner aparece e nada de marketing roda sem aceite.
3. Publicar o backend. O `db push` do container cria a tabela `PrivacyRequest`.
4. Publicar o frontend e a VSL (formulário, política, links do rodapé).
5. No painel do track (Configurações › Privacidade), conferir o link da política e a versão do texto.
