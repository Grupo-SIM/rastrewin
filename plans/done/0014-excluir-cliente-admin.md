# 0014 · Excluir cliente que nunca pagou, no admin

Status: **código concluído** em 11/12/2026 (plano escrito e aprovado em 11/12/2026). Publicação e conferência em produção pendentes, ver o fim. Mockup aprovado pelo usuário em 11/12/2026.

Progresso:

- [x] Etapa 0 · mockup aprovado em 11/12 (botão na linha, confirmação digitando o e-mail, aviso depois, celular)
- [x] Etapa 1 · backend: quem pode ser excluído e a rota de exclusão
- [x] Etapa 2 · admin: botão, janela de confirmação e aviso
- [x] Etapa 3 · documentação
- [x] Etapa 4 · validação local (11/12): todos os casos pela rota e pela tela; corrida "pagou com a janela
      aberta" recusada sem apagar; computador e celular; imagens Docker do backend e do frontend montadas e rodadas

## Objetivo

Dar ao admin autonomia para excluir, na aba Clientes, um cadastro que **nunca pagou**, principalmente os de teste
(como o cadastro de teste de afiliado de 08/12), sem pedir a ninguém para mexer no banco.

## Fora do escopo

- **Clientes que já pagaram, em qualquer momento:** continuam só com a exclusão da LGPD
  (`backend/src/privacy/privacy.service.ts`), que anonimiza e mantém o histórico de pagamento e de sorteios.
- **Dados do track** (visitas, eventos, vendas, funil): não mudam. Os testes feitos em modo teste já ficam fora dos
  números do painel.
- Excluir vários cadastros de uma vez, lixeira ou desfazer.

## Como fica para quem usa

- Na aba Clientes, uma coluna nova no fim da linha. Quem pode ser excluído mostra o botão "Excluir"; os demais
  mostram "—", com a dica "Já pagou: use a exclusão da LGPD" ou "Ganhador de sorteio".
- O botão abre uma janela de confirmação com:
    - nome, e-mail, data do cadastro, plano e "nunca pagou";
    - o que acontece: o cadastro some da lista e do banco; o painel de rastreamento não muda; a pessoa pode se
      cadastrar de novo com o mesmo e-mail;
    - o aviso para lead real: um Pix já gerado e pago depois não libera acesso, porque o cadastro não existe mais.
- "Excluir cadastro" só libera depois de digitar o e-mail do cadastro (maiúsculas não importam). "Cancelar", Esc
  ou clique fora fecham sem apagar.
- Depois de excluir, a linha some, o contador desce e aparece "Cadastro de <nome> excluído" por alguns segundos.
- Se o cadastro deixou de poder ser excluído enquanto a janela estava aberta (pagou nesse meio-tempo, virou
  ganhador, já foi excluído em outra aba), a janela mostra o motivo, não apaga nada, troca "Cancelar" por "Fechar"
  e a lista é relida (a linha passa a mostrar "—").
- No celular, o botão ocupa a largura do cartão ("Excluir cadastro") e a confirmação sobe de baixo.

## Decisões (aprovadas em 11/12/2026)

- **D1 · Quem pode ser excluído.** Só quem **nunca pagou**. No código, "nunca pagou" é tudo isto ao mesmo tempo:
    - `simpayOrderId` nulo (o campo nunca volta a nulo depois de um pagamento);
    - `paidAt` nulo e `status` `PENDING`;
    - não é admin;
    - não é ganhador de nenhum sorteio (`raffle.winnerUserId`). O admin pode escolher qualquer cliente como
      ganhador à mão, e apagar deixaria o sorteio apontando para um cadastro que não existe.

    Motivo do `simpayOrderId`: um ex-cliente que se cadastra de novo volta a `PENDING` com `paidAt` nulo
    (`backend/src/users/users.controller.ts`) e aparece na lista como "Cadastrado em", mas já pagou. Sem esse
    campo, o botão apareceria para ele.

- **D2 · Exclusão de verdade, não anonimização.** A linha do `User` é apagada. As participações (`Entry`) saem
  junto pelo `onDelete: Cascade` do schema (quem não pagou não participa, então é esperado zero). Nenhuma tabela
  muda: esta versão **não tem migration**.
- **D3 · Track intocado.** O backend não chama o track. Visitas, eventos e vendas continuam lá, e o funil não muda.
- **D4 · Dupla checagem no servidor.**
    - O servidor recebe o e-mail digitado e confere com o do cadastro.
    - A exclusão é um único `deleteMany` com todas as condições de D1 no `where`. Se o cadastro mudou entre abrir a
      janela e confirmar, nada é apagado e a resposta diz o motivo.
- **D5 · Registro sem dado pessoal.** O backend registra no log a exclusão com o id do admin, o id do cadastro e a
  hora. Nome, e-mail, CPF, telefone e Pix não vão para o log.

## Etapas

### Etapa 1 · Backend: quem pode ser excluído e a rota de exclusão

- `backend/src/admin/admin.controller.ts`, `GET /admin/users`:
    - cada cliente da lista ganha `canDelete` (D1, calculado no servidor) e `deleteBlock`, com o motivo quando não
      pode (`paid` ou `winner`);
    - o export em CSV não muda.
- Rota nova `POST /admin/users/:id/delete` com `{ confirmEmail }`, atrás do `AdminGuard` como as demais:
    - 404 "Este cadastro já foi excluído." quando o id não existe;
    - 400 quando o e-mail digitado não é o do cadastro;
    - 409 com o motivo quando D1 não vale mais ("Este cliente já pagou e não pode ser excluído por aqui. Para
      pagantes, use a exclusão da LGPD." / "Este cadastro é ganhador de um sorteio. Tire-o do sorteio antes.");
    - a exclusão em si é o `deleteMany` de D4; `count` 0 cai no 409 com o motivo lido de novo;
    - log de D5.

### Etapa 2 · Admin: botão, janela de confirmação e aviso

- `frontend/app/admin/page.tsx`:
    - nova coluna na tabela de clientes (`.arow.clients` ganha uma 9ª coluna estreita);
    - "Excluir" com ícone de lixeira quando `canDelete`, "—" com a dica do motivo nos demais.
- Componente novo `frontend/components/DeleteClientModal.tsx`:
    - mesmo padrão do `TwoFactorModal`: camada fixa, Esc e clique fora fecham;
    - foco no campo do e-mail ao abrir;
    - botão vermelho desabilitado até o e-mail bater e durante o envio;
    - erro do servidor mostrado dentro da janela (`.err`).
- Depois do sucesso:
    - a linha sai da lista local na hora e `userTotal` desce 1; em seguida a lista é relida em segundo plano, para
      os contadores das abas e dos filtros (que vêm do servidor) baterem;
    - o aviso "Cadastro de <nome> excluído" aparece no canto por 4 s.
- CSS em `frontend/app/globals.css`, com as classes do admin (`.abtn`, `.err`, cores atuais):
    - botão vermelho, aviso e janela;
    - no celular (`max-width: 1100px`), a janela vira painel de baixo e o botão ocupa o cartão.

### Etapa 3 · Documentação

- `docs/business-rules.md`: na regra do admin (linha "Rastrewin raffles"), quem pode ser excluído (D1), que é
  exclusão de verdade (D2), que o track não muda (D3) e que pagantes seguem pela LGPD.

### Etapa 4 · Validação local

- Postgres local descartável, backend e frontend rodando localmente, com cadastros semeados:
    - nunca pagou;
    - pagante ativo;
    - ex-cliente que se cadastrou de novo (`PENDING` com `simpayOrderId`);
    - nunca pagou mas ganhador de sorteio;
    - admin.
- Pela tela: o botão aparece só no primeiro caso; exclusão completa com o aviso e o contador.
- Direto na rota, com a sessão de admin:
    - cada caso bloqueado devolve o motivo certo e não apaga nada;
    - e-mail errado devolve 400;
    - sem sessão de admin devolve 401.
- Corrida: abrir a janela, marcar o cadastro como pago no banco local e confirmar. Esperado: 409 e nada apagado.
- Capturas no computador e no celular (skill `ui-screenshot-validation`), comparadas com o mockup.
- Montar e rodar as imagens Docker do backend e do frontend localmente.

## Pendente, por conta do usuário

Publicar o backend e o frontend e conferir em produção. Esta versão não tem migration.

## Validação local feita (11/12/2026)

- Postgres 15 descartável com cinco cadastros: nunca pagou (com uma participação em sorteio), lead, pagante
  ativo, ex-cliente que se cadastrou de novo e pendente marcado como ganhador; mais a conta admin.
- Pela rota:
    - sem sessão: 401;
    - e-mail errado: 400;
    - pagante, ex-cliente, ganhador e admin: 409 com o motivo de cada um;
    - id inexistente: 404;
    - nada apagado em nenhum desses casos.
- Pela tela (cliques de verdade), no computador:
    - o botão só aparece em quem nunca pagou;
    - a janela abre com o foco no e-mail e o botão desabilitado;
    - Esc fecha sem apagar;
    - o e-mail com maiúsculas libera o botão;
    - a exclusão some com a linha, desce o contador e mostra o aviso;
    - no banco, o cadastro e a participação foram apagados.
- Corrida: o cadastro foi marcado como pago no banco com a janela aberta. A exclusão foi recusada com o motivo, o
  botão virou "Fechar", a lista ao fundo passou a mostrar "Pago em" e "—", e nada foi apagado.
- Celular: botão "Excluir cadastro" na largura do cartão e janela subindo de baixo, como no mockup.
- Imagens Docker do backend e do frontend montadas e rodadas, as duas saudáveis:
    - a rota recusou o pagante e excluiu o teste;
    - o log mostra só os ids;
    - a tela servida pela imagem mostra o botão só em quem nunca pagou.
