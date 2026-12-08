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
2. **Formulário de cadastro (diagnóstico de 08/12, esperando a escolha do usuário):**
    - Depois que os eventos de campo entraram no ar (05/12, ~16h50), 12 pessoas reais chegaram aos planos e
      nenhuma tocou num campo do formulário. Uma tocou em "Continuar para o pagamento" com tudo vazio (erro
      "nome vazio") e saiu 8 s depois.
    - Elas ficam de 3 a 60 s na landing, descem até o fim da página e saem. A medição foi conferida: sem
      rolagem, a página só dispara o PageView.
    - Os `RegistrationStart` de antes de 05/12 dispararam com o preenchimento automático do navegador, então não
      contam como "começou a preencher".
    - O plano que já vem marcado é o Pro (R$ 500/ano). As vendas foram todas do Básico, e quem trocou de plano
      trocou para o Básico.
    - Propostas entregues, sem código ainda; a chave Pix e a cidade continuam no formulário.
    - Sem tráfego pago, qualquer mudança só poderá ser medida quando uma campanha voltar a rodar.
3. **Público "Cartão recusado sem compra 7d":** a regra está certa na Meta (evento `CartaoRecusado`,
   menos compradores), mas a tela de edição mostra "Selecione o evento" até o primeiro evento real
   chegar. Não salvar esse público pela tela antes disso. Depois do primeiro cartão recusado de verdade:
   conferir que chegou à Meta e que a tela mostra o evento. O "Pix gerado sem compra 7d" já está
   conferido: o primeiro Pix gerado real (02/12, 12:41) chegou à Meta e a tela passou a mostrar `PixGerado`.
4. **Público "VSL até o botão sem cadastro 30d"** (antes "VSL 75%"): passou a usar `VSLCTAUnlock`,
   porque a Meta descarta o parâmetro `percent`. Conferir se está enchendo, junto com "Visitantes VSL 30d"
   (em 01/12, os 7 públicos ainda mostravam 20, o mínimo da Meta).
5. **Custo por venda para empatar:** cada venda do Básico deixa R$ 135 líquidos, menos R$ 67,50 de comissão
   do afiliado, ou seja, R$ 67,50 (cerca de R$ 59 com o imposto da Meta). Esse é o limite do afiliado, que paga
   os anúncios. A campanha de 02/12 fechou com R$ 433 por venda, e a CA #002 teve 2 vendas de 28/11 a 08/12.

## Só se crescer

6. **Alerta "fbclid modificado no parâmetro fbc" na Meta:** parado (5% dos cadastros em 29/11, baixo
   impacto). Em 30/11 foi corrigido um corte do `fbclid` acima de 300
   caracteres na VSL, que pode explicar parte (não provado): rever o percentual depois do deploy.
   Se crescer (mais de 20% dos cadastros ou muitas compras), rodar
   [`track/scripts/fbc-check.sql`](../track/scripts/fbc-check.sql).
7. **Visitas com `{{campaign.name}}` literal:** link do anúncio aberto fora da entrega da Meta (o `fbclid` vem
   sem `adid`). De 21/11 a 01/12: 4 visitantes, 51 eventos; só 1 perdeu uma origem paga e nenhuma venda foi
   afetada. Decidido em 01/12: não corrigir agora. Rever se uma venda cair em "Sem campanha identificada" com
   `{{`, ou se a busca por `{{` na aba Eventos passar de umas 3 pessoas por semana. Ideia de correção, só no
   servidor do track: esse conjunto de UTMs (inteiro, não campo a campo) não troca uma origem já guardada, e a
   venda usa a do visitante. Segurar o `_fbc` no `t.js` não funciona: o Pixel da Meta o regrava.
8. **"Falha de rede ao falar com a Meta" em eventos do site:** a cópia do servidor não chegou à Meta (a do
   navegador chega com o mesmo `event_id`). Até 02/12, só 3 casos, todos em 02/12 (12:32 e 12:39), e as
   duas falhas das 12:39 chegaram à Meta pelo navegador. Os outros 54 erros do filtro "Meta: com erro"
   são do token sem acesso ao pixel em 28/11 (erro 100/33, até 12:41), já resolvido. Eventos do site não
   têm reenvio. Se as falhas de rede passarem de algumas por semana, ou atingirem `CompleteRegistration` ou
   `InitiateCheckout`: guardar o motivo técnico da falha e tentar de novo uma vez depois de 1 ou 2 s.
9. **Melhoria opcional: o Pixel perde o evento disparado logo antes de trocar de página.** Provado em
   laboratório em 04/12 (envios interceptados): o `CTAClick` do botão da VSL não sai pelo Pixel, porque a
   landing abre antes; `CompleteRegistration` e `InitiateCheckout` também não saem quando o navegador bloqueia
   a aba nova e o checkout abre na mesma aba (em outra aba, saem). Na Meta, os cadastros dos dois compradores
   (28/11 e 02/12) chegaram só pelo servidor. O servidor entrega todos (qualidade 9,3 no `CompleteRegistration`),
   então hoje só falta a cópia de reserva do navegador. Decidido em 04/12: não fazer agora (o ganho é pequeno
   e atrasa o clique). Fazer se as falhas do item 8 atingirem esses eventos: segurar a troca de página por uns
   300 a 500 ms no botão da VSL (`vsl/src/components/vsl/vsl-section.tsx`) e no checkout da mesma aba
   (`submitAndCheckout` em `frontend/app/page.tsx`).

## Afiliados em contas separadas (plano 0010)

Contexto e provas em [`plans/0010-afiliado-na-url-da-landing.md`](../plans/0010-afiliado-na-url-da-landing.md).
O repasse do `aff` no botão da VSL está publicado e conferido com visitantes reais (05/12). Na Meta, a regra
"URL contém `aff=`" encontra esses eventos.

- **Objetivo:** cada afiliado roda na própria conta, todas no Brasil inteiro, e as contas repetem menos as mesmas
  pessoas sem perder os visitantes de cada afiliado. Não é garantia de públicos separados no leilão.
- **Afiliados:**
    - A: Leonardo Coelho, `UTW0r9sz` (`rastrewin.com/?aff=UTW0r9sz` e `vsl.rastrewin.com/?aff=UTW0r9sz`), anúncios na CA #002.
    - B: Charles Cleyton, `8O5tbsKs` (`rastrewin.com/?aff=8O5tbsKs` e `vsl.rastrewin.com/?aff=8O5tbsKs`).
      A conta B é a CA #004 (1744910483886428).
    - Os dois códigos não se confundem na regra "contém": nenhum é o começo do outro, e eles não diferem só em
      maiúsculas.
- **Modo sem aviso (ligado desde 07/12):** não há mais aceite. O Pixel e a CAPI levam o `aff` na URL logo na
  chegada de quem não recusou. Quem recusa não entra em público nenhum, mas a comissão continua pelo cookie
  `_trck_aff`.

10. **Piloto: público do afiliado A na CA #004.**
    - Regra: público de site do pixel 2115421989106027, "URL contém `aff=UTW0r9sz`", 30 dias.
    - Nome sugerido: `RW · Afiliado A UTW0r9sz 30d`.
    - Criar sem ligar a nenhum conjunto e só com aprovação.
    - Diferente da conversão personalizada de teste, o público já nasce com os últimos 30 dias de eventos.
    - Conferido em 08/12, só leitura:
        - a CA #004 enxerga o pixel;
        - ela não tem nenhum público, campanha ou conversão personalizada.
    - Falta provar:
        - que a conta pode criar público com o pixel, que é compartilhado por outro business;
        - que o público fica pronto. O tamanho exibido não prova nada, porque a Meta mostra 20 como mínimo.
11. **Exclusão na conta B (CA #004):** excluir o público do item 10 nos conjuntos da conta B. Só com aprovação.
    - A exclusão é de uma via só: B exclui A. Assim ninguém se perde, porque quem clicou nos dois continua
      elegível na conta A. Basta configurar a Meta, sem código.
    - Em 08/12 a CA #004 não tinha forma de pagamento nem campanha.
    - Falta conferir que o conjunto aceita o público como exclusão.
    - Depois, acompanhar no painel (filtro `8O5tbsKs` em Eventos) se aparecem visitantes de B que já tinham
      passado por A.
    - Em 08/12 o código de B só tinha eventos de um visitante de teste (07/12).
12. **Vínculo do primeiro afiliado para a exclusão entre contas (adiado em 05/12, decisão do usuário).**
    - Regra pedida: quem chegou primeiro pelo afiliado A fica elegível só na conta A e é excluído da conta B, e o
      inverso para B.
    - Comissão e Purchase não mudam: quem recebe é decidido pela SimIntPay, que recebe o último código do cookie.
      Não foi verificado como a SimIntPay trata quem passou por A e depois por B.
    - O público por URL (item 10) olha cada visita, então quem clicou nos links de A e de B entra nos dois
      públicos. Com a exclusão de uma via só do piloto (item 11), isso não perde ninguém.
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
