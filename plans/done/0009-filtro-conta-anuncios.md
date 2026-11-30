# 0009: filtro "Conta de anúncios" no painel (track)

Código completo em 30/11/2026. Plano e prévia aprovados pelo usuário no mesmo dia.

## O que foi feito

1. Tabela `meta_ad_objects` (migration `0016_ad_objects`): de qual conta é cada ID de campanha, conjunto e
   anúncio. Preenchida pelo cache da Meta que já existia e a cada consulta, sem chamada extra.
2. Regra única `adAccounts` (`track/src/lib/dashboard/context.ts`) e menu `AdAccountFilter`, em Visão geral
   (Gasto e ROAS só da conta), Eventos, Faturamento, Páginas, Vídeos, Geo e Campanhas.
3. Conta e período seguem ao trocar de aba (`nav-link.tsx`, `carry-filters.ts`).
4. Item A: textos separam conta desligada no painel e desativada/encerrada na Meta.
5. Item B: aviso de gasto parcial na Visão geral.

Regras: [business-rules.md](../../docs/business-rules.md).

## Verificação (bancos descartáveis, envios externos interceptados)

- `test`, `test:rls` e `test:retention` (Postgres 15 e 18), `build`, migration sobre cache malformado.
- Traqueamento antes × depois: mesmas respostas, mesmas linhas gravadas e mesmos envios à Meta e ao GA4.
- App novo sem a migration `0016`: captura, webhook e abas sem filtro funcionam; só a aba com a conta
  escolhida falha.
- Sem `?conta=`, 39 telas iguais às de antes. Contas + "Sem conta" = total em todas as abas, com e sem
  afiliado; SQL igual a `parseUtmId` linha a linha.
- 200 mil eventos: 0,6 s com filtro na Visão geral (0,7 s sem).
- Nenhuma consulta à Meta por pré-carregamento de link.

## Conferido no painel real (30/11/2026)

- 21 a 26/11: 1.568 eventos (CA #001) + 264 (sem conta) = 1.832. Novembro: 12 + 6 + 1 = 19 pedidos,
  R$ 300 + 800 + 150 = R$ 1.250, e o gasto igual em Visão geral e Campanhas.
- Com uma conta escolhida, a nota do funil também cita a visita em outra origem (compra em outro aparelho).

## Achados corrigidos depois (30/11/2026, a pedido do usuário)

- Em Campanhas, uma venda com ID de outra conta podia entrar pelo **nome** da campanha, se as duas contas
  tivessem campanha com o mesmo nome. Agora o nome nunca leva a venda para outra conta.
- O botão de confirmar a remoção de uma conta saía verde; voltou a ser vermelho.
