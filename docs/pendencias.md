# Pendências

Lista viva do que está em aberto no produto, no código e nas campanhas. Atualizada em 01/12/2026.
Itens de servidor e infraestrutura ficam fora desta lista (são tratados à parte pela equipe).
Ao resolver um item, apague-o daqui no mesmo commit da mudança.

## Acompanhar nos próximos dias

1. **Campanha da CA #002:** passou dos R$ 210 em 01/12, sem cadastro atribuído na Meta e com 1 venda real no
   painel (28/11, que a Meta não atribuiu até o fim do prazo). Decidido em 01/12: manter como está, sem pausar o
   V03 e sem excluir o Acre. O saldo deve acabar por volta de 04 ou 05/12.
2. **Análise completa da campanha** (resultados x vendas reais, funil, criativos, evento de otimização,
   públicos): depois de 7 dias completos da CA #002, por volta de 05/12. Incluir V01 x V03 por anúncio e a
   concentração no Acre.
3. **Públicos "Pix gerado sem compra 7d" e "Cartão recusado sem compra 7d":** a regra está certa na Meta
   (eventos `PixGerado` e `CartaoRecusado`, menos compradores), mas a tela de edição mostra "Selecione o
   evento" até o primeiro evento real chegar. Não salvar esses dois pela tela antes disso. Depois do
   primeiro Pix gerado e do primeiro cartão recusado de verdade: conferir que chegaram à Meta e que a
   tela mostra o evento.
4. **Público "VSL até o botão sem cadastro 30d"** (antes "VSL 75%"): passou a usar `VSLCTAUnlock`,
   porque a Meta descarta o parâmetro `percent`. Conferir se está enchendo, junto com "Visitantes VSL 30d"
   (em 01/12, os 7 públicos ainda mostravam 20, o mínimo da Meta).
5. **Visitas por clique, taxa de aceite e plays por clique** depois das mudanças de 01/12 (banner mais rápido às
   08:31, barra fina à tarde): por volta de 03 ou 04/12, comparar visitas na Meta ÷ cliques no link com 29%
   (28/11), 33% (29/11) e 27% (30/11), e o aceite com 78% das escolhas.
6. **Pixel em URL longa na landing** (no ar desde 01/12): por volta de 03 ou 04/12, conferir na Meta, com
   visitas reais, se os eventos da landing pelo navegador batem com os do servidor. Na simulação bateram.

## Em esclarecimento

7. **Afiliados, revisão jurídica:** o trecho do cookie `_trck_aff` entrou na política em 20/11 às 23:24, depois da
   aprovação do jurídico (20/11, 12:45). Enviar o trecho ao advogado e perguntar se a versão do texto precisa
   subir (hoje `1` na política e no painel; subir pergunta de novo a todos).
   [Plano 0006](../plans/0006-afiliados-simintpay.md).
8. **Afiliados, telas do SimIntPay:** conferir no navegador plataforma, oferta, lista de ofertas e relatório. A
   comissão já foi comprovada na venda de 28/11.
9. **SimIntPay, filtro com várias plataformas:** selecionar duas ou mais chega como `A,B` e não acha nada (bug
   anterior aos afiliados, na coprodução e nos afiliados; outro repositório). Não é mais de um afiliado na venda.
10. **"Eventos por tipo":** o gráfico mostra os 12 tipos mais frequentes e esconde os raros (de 21 a 26/11, o
    `Purchase`). "Ver tabela" mostra todos.
11. **Exclusão no GA4 a pedido (LGPD):** a política promete até 15 dias; é manual, pelo painel (Configurações ›
    Privacidade). Nenhum pedido até 01/12.
12. **"Esqueci a senha":** acima de 5 pedidos em 10 minutos, a tela diz "Confira o e-mail" em vez de avisar o limite.

## Só se crescer

13. **Alerta "fbclid modificado no parâmetro fbc" na Meta:** parado (5% dos cadastros em 29/11, baixo
    impacto). Em 30/11 foi corrigido um corte do `fbclid` acima de 300
    caracteres na VSL, que pode explicar parte (não provado): rever o percentual depois do deploy.
    Se crescer (mais de 20% dos cadastros ou muitas compras), rodar
    [`track/scripts/fbc-check.sql`](../track/scripts/fbc-check.sql).
14. **Visitas com `{{campaign.name}}` literal:** link do anúncio aberto fora da entrega da Meta (o `fbclid` vem
    sem `adid`). De 21/11 a 01/12: 4 visitantes, 51 eventos; só 1 perdeu uma origem paga e nenhuma venda foi
    afetada. Decidido em 01/12: não corrigir agora. Rever se uma venda cair em "Sem campanha identificada" com
    `{{`, ou se a busca por `{{` na aba Eventos passar de umas 3 pessoas por semana. Ideia de correção, só no
    servidor do track: esse conjunto de UTMs (inteiro, não campo a campo) não troca uma origem já guardada, e a
    venda usa a do visitante. Segurar o `_fbc` no `t.js` não funciona: o Pixel da Meta o regrava.
