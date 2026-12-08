# Pendências

Lista viva do que está em aberto no produto, no código e nas campanhas. Atualizada em 08/12/2026.
Itens de servidor e infraestrutura ficam fora desta lista (são tratados à parte pela equipe).
Ao resolver um item, apague-o daqui no mesmo commit da mudança.

## Acompanhar nos próximos dias

1. **Campanha de 02/12 da CA #002 encerrada (decisão do usuário em 08/12):** pausar no Gerenciador, se ainda
   não foi, e não continuar com ela. Análise completa de 08/12 (02 a 08/12): R$ 433,33, 1 venda (Pix, 02/12, V01),
   2 cadastros, custo por venda de R$ 433. A entrega parou em 07/12, muito provavelmente por fim do saldo pré-pago
   (o gasto de 05 a 07/12 soma R$ 249,65, quase o Pix de R$ 250 de 04/12; o saldo não foi lido na Meta). O Advantage+ foi ligado em 06/12, tarde demais para julgar.
   O V01 levou 92% da verba e foi o único criativo que converteu. Otimizar para cadastro deu só 2 eventos em
   7 dias, longe do que a Meta precisa para aprender.
   Em 08/12 às 17:26 o painel ainda mostrava a campanha ativa (R$ 70/dia, R$ 2,47 gastos no dia).
2. **Público "Cartão recusado sem compra 7d":** a regra está certa na Meta (evento `CartaoRecusado`,
   menos compradores), mas a tela de edição mostra "Selecione o evento" até o primeiro evento real
   chegar. Não salvar esse público pela tela antes disso. Depois do primeiro cartão recusado de verdade:
   conferir que chegou à Meta e que a tela mostra o evento. O "Pix gerado sem compra 7d" já está
   conferido: o primeiro Pix gerado real (02/12, 12:41) chegou à Meta e a tela passou a mostrar `PixGerado`.
3. **Público "VSL até o botão sem cadastro 30d"** (antes "VSL 75%"): passou a usar `VSLCTAUnlock`,
   porque a Meta descarta o parâmetro `percent`. Conferir se está enchendo, junto com "Visitantes VSL 30d"
   (em 01/12, os 7 públicos ainda mostravam 20, o mínimo da Meta).
4. **Custo por venda para empatar:** cada venda do Básico deixa R$ 135 líquidos, menos R$ 67,50 de comissão
   do afiliado, ou seja, R$ 67,50 (cerca de R$ 59 com o imposto da Meta). Esse é o limite do afiliado, que paga
   os anúncios. A campanha de 02/12 fechou com R$ 433 por venda, e a CA #002 teve 2 vendas de 28/11 a 08/12.

## Só se crescer

5. **Alerta "fbclid modificado no parâmetro fbc" na Meta:** parado (5% dos cadastros em 29/11, baixo
   impacto). Em 30/11 foi corrigido um corte do `fbclid` acima de 300
   caracteres na VSL, que pode explicar parte (não provado): rever o percentual depois do deploy.
   Se crescer (mais de 20% dos cadastros ou muitas compras), rodar
   [`track/scripts/fbc-check.sql`](../track/scripts/fbc-check.sql).
6. **Visitas com `{{campaign.name}}` literal:** link do anúncio aberto fora da entrega da Meta (o `fbclid` vem
   sem `adid`). De 21/11 a 01/12: 4 visitantes, 51 eventos; só 1 perdeu uma origem paga e nenhuma venda foi
   afetada. Decidido em 01/12: não corrigir agora. Rever se uma venda cair em "Sem campanha identificada" com
   `{{`, ou se a busca por `{{` na aba Eventos passar de umas 3 pessoas por semana. Ideia de correção, só no
   servidor do track: esse conjunto de UTMs (inteiro, não campo a campo) não troca uma origem já guardada, e a
   venda usa a do visitante. Segurar o `_fbc` no `t.js` não funciona: o Pixel da Meta o regrava.
7. **"Falha de rede ao falar com a Meta" em eventos do site:** a cópia do servidor não chegou à Meta (a do
   navegador chega com o mesmo `event_id`). Até 02/12, só 3 casos, todos em 02/12 (12:32 e 12:39), e as
   duas falhas das 12:39 chegaram à Meta pelo navegador. Os outros 54 erros do filtro "Meta: com erro"
   são do token sem acesso ao pixel em 28/11 (erro 100/33, até 12:41), já resolvido. Eventos do site não
   têm reenvio. Se as falhas de rede passarem de algumas por semana, ou atingirem `CompleteRegistration` ou
   `InitiateCheckout`: guardar o motivo técnico da falha e tentar de novo uma vez depois de 1 ou 2 s.
8. **Melhoria opcional: o Pixel perde o evento disparado logo antes de trocar de página.** Provado em
   laboratório em 04/12 (envios interceptados): o `CTAClick` do botão da VSL não sai pelo Pixel, porque a
   landing abre antes; `CompleteRegistration` e `InitiateCheckout` também não saem quando o navegador bloqueia
   a aba nova e o checkout abre na mesma aba (em outra aba, saem). Na Meta, os cadastros dos dois compradores
   (28/11 e 02/12) chegaram só pelo servidor. O servidor entrega todos (qualidade 9,3 no `CompleteRegistration`),
   então hoje só falta a cópia de reserva do navegador. Decidido em 04/12: não fazer agora (o ganho é pequeno
   e atrasa o clique). Fazer se as falhas do item 7 atingirem esses eventos: segurar a troca de página por uns
   300 a 500 ms no botão da VSL (`vsl/src/components/vsl/vsl-section.tsx`) e no checkout da mesma aba
   (`submitAndCheckout` em `frontend/app/page.tsx`).

## Afiliados em contas separadas (plano 0010)

Contexto e provas em [`plans/0010-afiliado-na-url-da-landing.md`](../plans/0010-afiliado-na-url-da-landing.md).
O repasse do `aff` no botão da VSL está publicado e conferido com visitantes reais (05/12). Na Meta, a regra
"URL contém `aff=`" encontra esses eventos.

- **Objetivo:** cada afiliado roda na própria conta, todas no Brasil inteiro, e as contas repetem menos as mesmas
  pessoas sem perder os visitantes de cada afiliado. Não é garantia de públicos separados no leilão.
- **Afiliados:**
    - A: Leonardo Coelho, `UTW0r9sz` (`rastrewin.com/?aff=UTW0r9sz` e `vsl.rastrewin.com/?aff=UTW0r9sz`).
      Conta nova: CA #003 - Léo (2061472918164218). A anterior é a CA #002 - Léo (372377664738786).
    - B: Charles Cleyton, `8O5tbsKs` (`rastrewin.com/?aff=8O5tbsKs` e `vsl.rastrewin.com/?aff=8O5tbsKs`).
      Conta: CA #004 - Charles (1744910483886428).
    - As quatro contas estão no painel (Configurações › Contas de anúncio) com os mesmos nomes da Meta, e as
      três ativas com "Conexão OK" em 08/12. As campanhas são criadas e publicadas à mão pela equipe.
    - Os dois códigos não se confundem na regra "contém": nenhum é o começo do outro, e eles não diferem só em
      maiúsculas.
- **Modo sem aviso (ligado desde 07/12):** não há mais aceite. O Pixel e a CAPI levam o `aff` na URL logo na
  chegada de quem não recusou. Quem recusa não entra em público nenhum, mas a comissão continua pelo cookie
  `_trck_aff`.

9. **Públicos por afiliado criados em 08/12 (sem uso em nenhum conjunto):**
    - `RW · LEO · Visitantes 30d` (120256315834140161), na CA #004 - Charles: pixel 2115421989106027,
      "URL contém `aff=UTW0r9sz`", 30 dias, com os últimos 30 dias de eventos. É o único previsto para exclusão.
    - `RW · Charles · Visitantes 30d` (120252455501970033), na CA #003 - Léo: mesma regra com `aff=8O5tbsKs`.
      Fica pronto para uso futuro, sem exclusão inversa.
    - Em 08/12 os dois estavam ativos e em preenchimento na Meta, com 20 de tamanho (o mínimo exibido).
    - Teste dos links oficiais em 08/12, um por afiliado, em sessão separada: o `aff` passou pela VSL, pelo
      botão, pela landing, pelo TrackSIM, pelo Pixel e pela CAPI (mesmo `event_id`, `events_received: 1`) e
      chegou ao checkout. A recusa em "Preferências de cookies" bloqueou todo envio de anúncio. O Purchase do
      Léo está conferido com a venda 335a9058 (02/12). Os visitantes do teste estão marcados como teste.
    - Falta:
        - confirmar que os dois públicos ficaram prontos;
        - validar o Purchase do Charles na primeira venda real dele.
10. **Exclusão na conta B (CA #004 - Charles):** excluir o `RW · LEO · Visitantes 30d` nos conjuntos da conta B.
    Só com aprovação.
    - A exclusão é de uma via só: B exclui A. Assim ninguém se perde, porque quem clicou nos dois continua
      elegível na conta do Léo. Basta configurar a Meta, sem código.
    - Falta conferir, pela tela, que o conjunto da CA #004 oferece o público como exclusão: abrir um conjunto em
      rascunho, Público › Excluir, buscar "RW · LEO" e sair sem salvar.
    - Depois, acompanhar no painel (filtro `8O5tbsKs` em Eventos) se aparecem visitantes de B que já tinham
      passado por A.
11. **Vínculo do primeiro afiliado para a exclusão entre contas (adiado em 05/12, decisão do usuário).**
    - Regra pedida: quem chegou primeiro pelo afiliado A fica elegível só na conta A e é excluído da conta B, e o
      inverso para B.
    - Comissão e Purchase não mudam: quem recebe é decidido pela SimIntPay, que recebe o último código do cookie.
      Não foi verificado como a SimIntPay trata quem passou por A e depois por B.
    - O público por URL (item 9) olha cada visita, então quem clicou nos links de A e de B entra nos dois
      públicos. Com a exclusão de uma via só do piloto (item 10), isso não perde ninguém.
    - Com exclusão mútua (A também excluindo B, ou C e D excluindo todos os outros), quem clicou em dois afiliados
      sai das duas contas. É aí que o vínculo passa a valer.
    - Hoje o TrackSIM só guarda o último clique: um novo `?aff=` troca o cookie `_trck_aff` e o `affiliate_code`
      do visitante. Cada evento guarda o código do momento, e a jornada mostra o primeiro afiliado, mas só como
      leitura.
    - Desenho proposto:
        - vínculo na primeira visita sem recusa e com código válido (no modo com aviso, no aceite), gravado uma vez
          numa operação única (abas simultâneas: o primeiro vence), em campos novos (migration), separado da
          comissão e do `_trck_aff`;
        - validade de 30 dias;
        - evento `AffiliateAssigned_<apelido>` uma vez por vínculo, pelo Pixel e pela CAPI com o mesmo `event_id`,
          sem GA4. Os apelidos vêm de uma lista de afiliados com conta própria em Configurações;
        - públicos de 30 dias, cada conta com o seu, a partir do pixel;
        - o vínculo aparece na jornada do visitante.
    - Decisões em aberto:
        - fonte do código no vínculo (recomendado: URL, e o cookie quando a URL não tiver código);
        - a lista de apelidos.
    - Riscos:
        - a mudança no `t.js` pode parar todo o rastreio se quebrar: isolar o código novo e deixar uma chave para
          desligar;
        - quem chega por A num aparelho e por B em outro pode ser excluído das duas contas;
        - a Meta não tira a pessoa do público na recusa ou na revogação; ela sai em até 30 dias.
    - Implementar quando acontecer qualquer um destes:
        1. a exclusão virar mútua, ou C e D entrarem com exclusões;
        2. as contas de A e de B rodando juntas com volume relevante;
        3. visitantes com os dois afiliados aparecendo no painel (filtro de afiliado em Eventos);
        4. um afiliado reclamando de lead "roubado".
