# 0012 · Botão do modo de privacidade (troca automática)

Status: **código concluído** (07/12/2026), ainda não publicado. Aprovado pelo usuário em 07/12/2026 com D1 a D4
recomendados.

Pendente, por conta do usuário: publicar e conferir em produção. Esta versão inclui a migration 0019, e a página da
política lê a rota nova do track (`GET /api/privacy/policy`): enquanto a rota não existir, ela mostra o texto do modo
com aviso (D1).

Progresso:

- [x] Etapa 0 · mockup aprovado em 07/12
- [x] Etapa 1 · histórico de trocas (migration 0019)
- [x] Etapa 2 · textos do cartão por modo
- [x] Etapa 3 · troca pelo botão
- [x] Etapa 4 · estado público da política
- [x] Etapa 5 · página da política com os dois textos
- [x] Etapa 6 · documentação
- [x] Etapa 7 · validação local (07/12): troca nos dois sentidos pelo painel; rastrewin.com e VSL sem aviso e
      rastreando, depois com aviso e sem rastreio antes do aceite (computador e celular); textos do cartão de cada
      modo; política com o texto, a versão e "Versões anteriores" certos em até ~1 min; histórico com as duas trocas;
      política com o track fora do ar mostra o texto do modo com aviso; imagens Docker do track e do frontend
      montadas e rodadas

## Objetivo

Trocar o modo de privacidade com um botão no painel, sem push nem deploy. A troca entra no ar em cerca de 1 minuto
e muda tudo junto:

- o comportamento do `t.js` nos dois sites (já é assim hoje);
- a página da política (`rastrewin.com/privacidade`), que passa a mostrar o texto aprovado do modo ligado;
- o número da versão do texto, que sobe sozinho;
- os textos do cartão de preferências, que passam a ser os do modo ligado.

**Por quê:** hoje, voltar ao modo com aviso exige trocar a página da política no código, publicar o frontend e
mexer em três campos do painel no mesmo dia. Numa emergência (orientação nova do advogado ou da ANPD), isso atrasa a
volta e abre espaço para a política publicada não bater com o que o site faz.

## Fora do escopo

- Escrever ou mudar o texto de qualquer política. O botão só alterna entre as duas que o advogado já aprovou: a do
  modo com aviso (versão 1, 20/11/2026) e a do modo sem aviso (versão 2, 07/12/2026). Uma política diferente
  dessas duas continua passando pelo advogado, pelo código e por um deploy.
- Agendar a troca para uma data futura.

## Como fica para quem usa

Em Configurações › Privacidade:

1. O "Modo de privacidade" vira uma escolha com um botão "Trocar modo".
2. Antes de salvar, um aviso de confirmação diz o que vai acontecer. Indo para o modo com aviso:
    - todos os visitantes veem o aviso de novo, inclusive quem já tinha aceitado;
    - as visitas e os plays do painel caem;
    - a política passa a dizer que nada é coletado sem aceite.

    Indo para o modo sem aviso, diz o inverso.

3. Ao confirmar, o painel salva o modo, sobe a versão e registra a troca (data, versão e quem trocou). Mostra
   "Os sites e a política mudam em até 1 minuto".
4. Um quadro "Histórico de trocas" lista cada troca, com data, modo, versão e usuário.

O campo "Versão do texto" continua para quem mudar os textos no modo com aviso e quiser pedir a escolha de novo,
mas deixa de ser preenchido à mão na troca de modo.

## Decisões para o usuário

- **D1 · Se a página da política não conseguir consultar o modo** (track fora do ar): mostrar a política do modo
  com aviso. **Recomendado.** O `t.js` também vem do track, então, com o track fora do ar, nada é rastreado, e a
  política do modo com aviso continua verdadeira. A alternativa é guardar a última resposta, que pode estar errada
  se a troca aconteceu enquanto o track estava fora.
- **D2 · Numeração das versões:** cada troca sobe a versão em 1 (a próxima seria a 3), e a página mostra "Versão 3 ·
  em vigor desde <data da troca>" com o texto do modo ligado. **Recomendado:** é o que faz o aviso aparecer de novo
  para todos ao voltar ao modo com aviso. A alternativa é cada modo ter um número fixo (1 e 2), mas aí quem aceitou
  a versão 1 em novembro contaria como aceite ao voltar, sem ver o aviso de novo.
- **D3 · Histórico na página da política:** uma seção curta "Versões anteriores" no fim da política, com as datas
  de cada versão e o modo de cada uma. **Recomendado:** mostra ao visitante (e à ANPD, se perguntar) qual base
  valia em cada período. A alternativa é deixar o histórico só no painel.
- **D4 · Textos do cartão já trocados no painel:** cada modo passa a ter o seu jogo de textos, guardado
  separadamente. Os textos salvos hoje (os do modo sem aviso, iguais aos do rascunho aprovado) viram o padrão do
  modo sem aviso no código e saem do banco. **Recomendado:** a troca nunca mistura textos de um modo com o outro.

## Para o advogado (confirmação rápida)

- As duas políticas ficam aprovadas para alternar quando o usuário decidir, sem nova revisão a cada troca.
- A numeração de D2 e o histórico de D3.

## Etapas

Cada etapa termina com commit e atualização deste plano.

### Etapa 0 · Mockup (antes de qualquer código)

Mockup em HTML do quadro de Privacidade do painel (botão, aviso de confirmação, histórico) e do fim da página da
política com "Versões anteriores". Só sigo com a aprovação do usuário.

### Etapa 1 · Histórico de trocas (track)

- Migration `0019`: tabela `privacy_mode_changes` (id, modo, versão, data, usuário que trocou), com
  `app_private.secure_table`, como as demais. Só o painel grava. A leitura pública só vê modo, versão e data, nunca
  o usuário.
- Já nasce com o histórico tirado do próprio banco, sem datas fixas no código:
    - a versão atual, com o modo atual, datada pela última gravação das configurações (em produção, a troca
      para o modo sem aviso, versão 2, em 07/12/2026);
    - as versões anteriores encontradas nas escolhas de cookies, como modo com aviso (antes deste plano o modo
      sem aviso só existiu na versão atual), datadas pela primeira escolha registrada com cada uma;
    - quem trocou fica em branco nessas linhas (o painel mostra "—").
- `scripts/test-rls.ts` passa a cobrir a tabela nova.

### Etapa 2 · Textos do cartão por modo (track)

- `src/lib/privacy/consent-texts.ts`: dois jogos de padrão, o atual (modo com aviso) e o do rascunho aprovado (modo
  sem aviso). `resolveConsentTexts` recebe o modo.
- Os textos trocados no painel ficam guardados por modo (mesma coluna `consent_texts`, com uma chave por modo).
  A migration da etapa 1 converte o que está salvo hoje (D4).
- Testes em `consent-texts.test.ts`.

### Etapa 3 · Troca pelo botão (track)

- `savePrivacy` em `src/app/painel/config/actions.ts`: ao trocar o modo, sobe a versão em 1, grava o modo e a linha
  do histórico numa transação só. Continua só para Administrador (`denyUnlessAdmin`).
- `privacy-form.tsx`: o botão, o aviso de confirmação e o quadro do histórico, conforme o mockup aprovado.
- A regra de hoje ("suba a versão ao trocar o modo") sai, porque a versão passa a subir sozinha.

### Etapa 4 · Estado público da política (track)

- Rota nova `GET /api/privacy/policy`: devolve só o modo, a versão, a data em que ela entrou em vigor e o histórico
  (modo, versão, data). Sem dado pessoal e sem usuário. Cache de 60 s, como o `/api/config/public`.

### Etapa 5 · Página da política com os dois textos (frontend)

- `frontend/app/privacidade/page.tsx` guarda os dois textos aprovados: o da versão 1 (recuperado do histórico do
  Git, antes de `7337cd6`) e o da versão 2. As seções que mudam entre eles viram variantes; as iguais ficam uma vez só.
- A página consulta `GET /api/privacy/policy` no servidor, com revalidação de 60 s (ler antes o guia de cache do
  Next 16 em `node_modules/next/dist/docs/`), e mostra o texto do modo ligado, a versão e a data. Se a consulta
  falhar: D1.
- "Versões anteriores" no fim (D3).

### Etapa 6 · Documentação

- `docs/business-rules.md` (Privacy), `track/docs/lgpd.md` ("Modo sem aviso"): a troca pelo botão, o que muda
  sozinho e o que ainda exige o advogado.

### Etapa 7 · Validação local

- Track, frontend e VSL locais, com banco descartável. Trocar de um modo para o outro e de volta, e conferir em até
  1 minuto: o aviso aparece ou some nos dois sites; a política troca o texto, a versão e a data; os textos do
  cartão trocam; o histórico registra as duas trocas.
- Prints no computador e no celular (painel, política e cartão).
- Imagens Docker do track e do frontend montadas e rodadas antes do push.

Esta versão inclui a migration 0019.
