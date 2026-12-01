# Pendências

Lista viva do que está em aberto no produto, no código e nas campanhas. Atualizada em 01/12/2026.
Itens de servidor e infraestrutura ficam fora desta lista (são tratados à parte pela equipe).
Ao resolver um item, apague-o daqui no mesmo commit da mudança.

## Acompanhar nos próximos dias

1. **Venda de 28/11 (pedido `7e9262a1`):** conferir na Meta, até 01/12, se a compra e o cadastro foram
   atribuídos à campanha da CA #002. O envio à Meta saiu certo (status 200, `fbc` intacto); compras no
   iPhone podem levar até 3 dias para aparecer.
2. **Campanha da CA #002:** sem mudanças por enquanto. Reavaliar se chegar a uns R$ 210 gastos sem
   nenhum cadastro. O saldo de cerca de R$ 255 (27/11) dura até mais ou menos 01/12.
3. **Análise completa da campanha** (resultados x vendas reais, funil, criativos, evento de otimização,
   públicos): depois de 7 dias completos da CA #002, por volta de 05/12.
4. **Públicos "Pix gerado sem compra 7d" e "Cartão recusado sem compra 7d":** a regra está certa na Meta
   (eventos `PixGerado` e `CartaoRecusado`, menos compradores), mas a tela de edição mostra "Selecione o
   evento" até o primeiro evento real chegar. Não salvar esses dois pela tela antes disso. Depois do
   primeiro Pix gerado e do primeiro cartão recusado de verdade: conferir que chegaram à Meta e que a
   tela mostra o evento.
5. **Público "VSL até o botão sem cadastro 30d"** (antes "VSL 75%"): passou a usar `VSLCTAUnlock`,
   porque a Meta descarta o parâmetro `percent`. Conferir em alguns dias se está enchendo, junto com
   "Visitantes VSL 30d".

- **Visitas por clique depois do banner mais rápido** (no ar desde 01/12, 08:31): por volta de 03 ou
  04/12, comparar visitas na Meta ÷ cliques no link com 29% (28/11), 33% (29/11) e 27% (30/11).
- **Pixel em URL longa na landing** (no ar desde 01/12): por volta de 03 ou 04/12, conferir na Meta, com
  visitas reais, se os eventos da landing pelo navegador batem com os do servidor. Na simulação bateram.
- **Cookies no iPhone** (rota `/rw/cookies`): depois de no ar, em um iPhone real, aceitar o banner e voltar
  depois de mais de 7 dias sem visitar. O banner não pode aparecer de novo, e o visitante e o código do
  afiliado têm de ser os mesmos.

- **Barra fina de cookies na VSL** (aprovada em 01/12): depois de no ar, abrir um anúncio real no Instagram do
  iPhone e do Android e conferir que título, subtítulo e play ficam livres; em alguns dias, comparar a taxa de
  aceite e os plays por clique.

## Decisões aprovadas e adiadas

6. **Texto novo dos anúncios**, deixando claro que participar das promoções é grátis: aprovado, ainda
   não aplicado. Trocar o texto reinicia o aprendizado da Meta.
7. **Landing (rastrewin.com):** o texto "sorteios/dia" aparece ao lado do preço dos planos. Mostrar uma
   prévia antes de mexer.

8. **Público de compradores por lista de clientes** (e-mail e telefone, enviado à mão no Gerenciador
   de Anúncios), para excluir da campanha quem o Pixel não consegue ligar à conta (caso da compradora de
   28/11, que viu o anúncio de novo em 29/11). Adiado; antes, confirmar que a política de privacidade
   cobre o envio.

## Afiliados ([plano 0006](../plans/0006-afiliados-simintpay.md))

9. Resolvido em 28/11: o SimIntPay reconhece o afiliado e manda a comissão na venda. Continuam abertos:
   revisão jurídica do texto, conferir as telas reais do SimIntPay e o caso raro de mais de um afiliado
   (`A,B`).

## Clientes

10. **Recuperar Pix expirados:** pedidos `e76270e6` (Básico) e `de386b12` (Pro). Confirmar se a mensagem
    de recuperação já foi enviada.
11. **Telefones cortados no cadastro** (aparecem como `(55)` seguido de um dígito diferente de 9), por
    exemplo nos pedidos `e865d91b` e `de386b12`: com os números certos, preparar a correção para revisão.

## Melhorias no painel (propostas, não feitas)

12. **"Eventos por tipo":** o gráfico mostra no máximo 12 tipos.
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

## Para mais tarde

- **Antes de usar Google Ads:** a VSL precisa repassar `gclid`/`gbraid`/`wbraid`; a revogação do
  consentimento precisa apagar `_gcl_aw`/`_gcl_gb`/`_gcl_dc`; ligar o GA4 ao Google Ads e importar só
  `generate_lead` e `purchase`.
- **Opcionais:** processo para apagar dados do GA4 a pedido (LGPD) em até 15 dias; mensagem clara no
  "esqueci a senha" quando há muitas tentativas.
