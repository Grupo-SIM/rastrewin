# Pendências

Lista viva do que está em aberto no produto, no código e nas campanhas. Atualizada em 28/11/2026.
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

## Decisões aprovadas e adiadas

4. **Texto novo dos anúncios**, deixando claro que participar das promoções é grátis: aprovado, ainda
   não aplicado. Trocar o texto reinicia o aprendizado da Meta.
5. **Landing (rastrewin.com):** o texto "sorteios/dia" aparece ao lado do preço dos planos. Mostrar uma
   prévia antes de mexer.

## Afiliados ([plano 0006](../plans/0006-afiliados-simintpay.md))

6. Resolvido em 28/11: o SimIntPay reconhece o afiliado e manda a comissão na venda. Continuam abertos:
   revisão jurídica do texto, conferir as telas reais do SimIntPay e o caso raro de mais de um afiliado
   (`A,B`).

## Clientes

7. **Recuperar Pix expirados:** pedidos `e76270e6` (Básico) e `de386b12` (Pro). Confirmar se a mensagem
   de recuperação já foi enviada.
8. **Telefones cortados no cadastro** (aparecem como `(55)` seguido de um dígito diferente de 9), por
   exemplo nos pedidos `e865d91b` e `de386b12`: com os números certos, preparar a correção para revisão.

## Melhorias no painel (propostas, não feitas)

9. **"Gasto de Ontem" na Visão geral:** pode mostrar um valor parcial por algumas horas, até a
   atualização em segundo plano. Correção: tratar como vencida a cópia do cache buscada antes do fim do
   período (`track/src/lib/campaigns/cache.ts`).
10. **"Eventos por tipo":** o gráfico mostra no máximo 12 tipos.
11. **Alerta "fbclid modificado no parâmetro fbc" na Meta:** parado (7% dos cadastros em 28/11, baixo
    impacto). Se crescer (mais de 20% dos cadastros ou muitas compras), rodar
    [`track/scripts/fbc-check.sql`](../track/scripts/fbc-check.sql).

## Para mais tarde

- **Antes de usar Google Ads:** a VSL precisa repassar `gclid`/`gbraid`/`wbraid`; a revogação do
  consentimento precisa apagar `_gcl_aw`/`_gcl_gb`/`_gcl_dc`; ligar o GA4 ao Google Ads e importar só
  `generate_lead` e `purchase`.
- **Opcionais:** processo para apagar dados do GA4 a pedido (LGPD) em até 15 dias; mensagem clara no
  "esqueci a senha" quando há muitas tentativas.
