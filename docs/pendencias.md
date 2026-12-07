# Pendências

Lista viva do que está em aberto no produto, no código e nas campanhas. Atualizada em 07/12/2026.
Itens de servidor e infraestrutura ficam fora desta lista (são tratados à parte pela equipe).
Ao resolver um item, apague-o daqui no mesmo commit da mudança.

## Acompanhar nos próximos dias

1. **Campanha da CA #002:** a de 28/11 foi pausada em 01/12 (R$ 228,94, 1 venda, do V01). A de 02/12 tem
   público Advantage+ desligado e só celular (Facebook e Instagram). Até 04/12: R$ 141,42 e 1 venda real
   (02/12, Pix, V01, atribuída pela Meta); gasta menos que os R$ 70/dia; a Meta pôs 93% da verba no V01. As duas
   vendas da CA #002 vieram do Acre. Decidido: não mexer na campanha até a análise completa.
2. **Análise completa da campanha de 02/12** (resultados x vendas reais, funil, criativos, evento de
   otimização, públicos): depois de 7 dias completos, por volta de 08/12. Uma análise parcial foi feita em
   04/12.
3. **Público "Cartão recusado sem compra 7d":** a regra está certa na Meta (evento `CartaoRecusado`,
   menos compradores), mas a tela de edição mostra "Selecione o evento" até o primeiro evento real
   chegar. Não salvar esse público pela tela antes disso. Depois do primeiro cartão recusado de verdade:
   conferir que chegou à Meta e que a tela mostra o evento. O "Pix gerado sem compra 7d" já está
   conferido: o primeiro Pix gerado real (02/12, 12:41) chegou à Meta e a tela passou a mostrar `PixGerado`.
4. **Público "VSL até o botão sem cadastro 30d"** (antes "VSL 75%"): passou a usar `VSLCTAUnlock`,
   porque a Meta descarta o parâmetro `percent`. Conferir se está enchendo, junto com "Visitantes VSL 30d"
   (em 01/12, os 7 públicos ainda mostravam 20, o mínimo da Meta).
5. **Cartão completo de volta na VSL x contagem de visitas:** com a barra fina (01 a 04/12), os visitantes no
   painel ÷ cliques no link caíram cerca de ⅓ (de 37%, 28% e 29% em 28 a 30/11 para 18%, 22% e 20% em 01 a
   03/12), e as visitas na Meta ÷ cliques caíram de ~30% para ~16%, com o aceite de quem escolhe igual (77% x
   78%). Decidido em 04/12: voltar ao cartão completo, que aparece junto com a página. Uns 3 dias depois de
   entrar no ar, conferir se as visitas por clique voltaram perto de ~31% e se a taxa de play (~47–50%) se
   manteve.
6. **Custo por venda para empatar:** cada venda do Básico deixa R$ 135 líquidos, menos R$ 67,50 de comissão
   do afiliado, ou seja, R$ 67,50 (cerca de R$ 59 com o imposto da Meta). Em 04/12 o custo por venda era
   R$ 141 na campanha de 02/12 e R$ 185 na CA #002 desde 28/11.

## Só se crescer

7. **Alerta "fbclid modificado no parâmetro fbc" na Meta:** parado (5% dos cadastros em 29/11, baixo
   impacto). Em 30/11 foi corrigido um corte do `fbclid` acima de 300
   caracteres na VSL, que pode explicar parte (não provado): rever o percentual depois do deploy.
   Se crescer (mais de 20% dos cadastros ou muitas compras), rodar
   [`track/scripts/fbc-check.sql`](../track/scripts/fbc-check.sql).
8. **Visitas com `{{campaign.name}}` literal:** link do anúncio aberto fora da entrega da Meta (o `fbclid` vem
   sem `adid`). De 21/11 a 01/12: 4 visitantes, 51 eventos; só 1 perdeu uma origem paga e nenhuma venda foi
   afetada. Decidido em 01/12: não corrigir agora. Rever se uma venda cair em "Sem campanha identificada" com
   `{{`, ou se a busca por `{{` na aba Eventos passar de umas 3 pessoas por semana. Ideia de correção, só no
   servidor do track: esse conjunto de UTMs (inteiro, não campo a campo) não troca uma origem já guardada, e a
   venda usa a do visitante. Segurar o `_fbc` no `t.js` não funciona: o Pixel da Meta o regrava.
9. **"Falha de rede ao falar com a Meta" em eventos do site:** a cópia do servidor não chegou à Meta (a do
   navegador chega com o mesmo `event_id`). Até 02/12, só 3 casos, todos em 02/12 (12:32 e 12:39), e as
   duas falhas das 12:39 chegaram à Meta pelo navegador. Os outros 54 erros do filtro "Meta: com erro"
   são do token sem acesso ao pixel em 28/11 (erro 100/33, até 12:41), já resolvido. Eventos do site não
   têm reenvio. Se as falhas de rede passarem de algumas por semana, ou atingirem `CompleteRegistration` ou
   `InitiateCheckout`: guardar o motivo técnico da falha e tentar de novo uma vez depois de 1 ou 2 s.
10. **Melhoria opcional: o Pixel perde o evento disparado logo antes de trocar de página.** Provado em
    laboratório em 04/12 (envios interceptados): o `CTAClick` do botão da VSL não sai pelo Pixel, porque a
    landing abre antes; `CompleteRegistration` e `InitiateCheckout` também não saem quando o navegador bloqueia
    a aba nova e o checkout abre na mesma aba (em outra aba, saem). Na Meta, os cadastros dos dois compradores
    (28/11 e 02/12) chegaram só pelo servidor. O servidor entrega todos (qualidade 9,3 no `CompleteRegistration`),
    então hoje só falta a cópia de reserva do navegador. Decidido em 04/12: não fazer agora (o ganho é pequeno
    e atrasa o clique). Fazer se as falhas do item 9 atingirem esses eventos: segurar a troca de página por uns
    300 a 500 ms no botão da VSL (`vsl/src/components/vsl/vsl-section.tsx`) e no checkout da mesma aba
    (`submitAndCheckout` em `frontend/app/page.tsx`).

## Afiliados em contas separadas (plano 0010)

Contexto e provas em [`plans/0010-afiliado-na-url-da-landing.md`](../plans/0010-afiliado-na-url-da-landing.md).
O repasse do `aff` no botão da VSL está publicado e conferido com visitantes reais (05/12). Na Meta, a regra
"URL contém `aff=`" encontra esses eventos.

11. **Dados do afiliado B (com o usuário):** falta o link oficial (o código `aff`) e qual é a conta de anúncios B
    (e C, se houver). Os itens 12 a 14 dependem disso. A CA #003 (1469253481343384) enxerga o pixel e é
    candidata, sem confirmação.
12. **Público por afiliado:** público de site "URL contém `aff=<código>`", de 30 dias, um por afiliado. Criar na
    conta que vai usar a exclusão, sem ligar a nenhum conjunto e só com aprovação.
    - Antes, conferir se essa conta tem acesso ao pixel 2115421989106027.
    - Conferir também se nenhum código é o começo de outro: a regra "contém" ignora maiúsculas.
13. **Exclusão na conta B:** excluir o público do afiliado A nos conjuntos da conta B. Só com aprovação.
14. **Proposta de divisão das contas por região:**
    - Grupos de estados sem repetição, um por conta. O Acre fica inteiro numa conta só: de 27/11 a 04/12
      teve 38 de 98 visitantes, as 2 vendas e o CPM mais barato.
    - Exclusão de quem viu os vídeos ou interagiu com os anúncios das outras contas, se cada conta usar
      vídeos próprios.
    - Teste A/B contra uma conta só com a mesma verba, porque contas do mesmo anunciante se sobrepõem no
      leilão.
    - Os dados de região da CA #002 e da aba Geo já foram levantados. A montagem pode ser pelo usuário, ou
      por nós, pausada e só com aprovação.
15. **Conversão personalizada de teste** `teste aff UTW0r9sz` (1684190266723573, CA #002), criada em 04/12 para
    provar a regra. Nenhuma campanha a usa. Pode ficar como termômetro das visitas do afiliado A ou ser apagada.
    O evento `AffiliateLanding` foi adiado: com a regra por URL funcionando, não é necessário.
16. **Vínculo do primeiro afiliado para a exclusão entre contas (adiado em 05/12, decisão do usuário).**
    - Regra pedida: quem chegou primeiro pelo afiliado A fica elegível só na conta A e é excluído da conta B, e o
      inverso para B.
    - O público por URL (item 12) põe nos dois públicos quem clicou nos links de A e de B. Com o volume atual,
      quase ninguém faz isso, então ele basta para começar.
    - Hoje o TrackSIM só guarda o último clique: um novo `?aff=` troca o cookie `_trck_aff` e o `affiliate_code`
      do visitante.
    - Desenho proposto:
        - vínculo com aceite e código válido, gravado uma vez numa operação única (abas simultâneas: o primeiro
          vence), em campos novos (migration), separado da comissão e do `_trck_aff`;
        - validade de 30 dias;
        - evento `AffiliateAssigned_<apelido>` uma vez por vínculo, pelo Pixel e pela CAPI com o mesmo `event_id`,
          sem GA4. Os apelidos vêm de uma lista de afiliados com conta própria em Configurações;
        - públicos de 30 dias, cada conta com o seu, a partir do pixel;
        - o vínculo aparece na jornada do visitante.
    - Decisões em aberto:
        - fonte do código no aceite (recomendado: URL, e o cookie quando a URL não tiver código);
        - a lista de apelidos.
    - Riscos:
        - a mudança no `t.js` pode parar todo o rastreio se quebrar: isolar o código novo e deixar uma chave para
          desligar;
        - quem chega por A num aparelho e por B em outro pode ser excluído das duas contas;
        - a Meta não tira a pessoa do público na revogação; ela sai em até 30 dias.
    - Implementar quando acontecer qualquer um destes:
        1. as contas de A e de B rodando juntas com volume relevante;
        2. visitantes com os dois afiliados aparecendo no painel (filtro de afiliado em Eventos);
        3. um afiliado reclamando de lead "roubado".

## Rastreio sem aviso (plano 0011)

17. **Ligar o modo sem aviso (legítimo interesse):** o código está pronto e o modo está desligado (Configurações ›
    Privacidade › "Modo de privacidade"). Antes de ligar:
    - o advogado revisa o [rascunho da política](politica-legitimo-interesse-rascunho.md): base legal, teste de
      balanceamento, recusa só pelo rodapé (D1) e envio de vendas sem visitante (D2);
    - os trechos aprovados entram em `frontend/app/privacidade/page.tsx`, com a versão nova;
    - no mesmo dia, no painel: o modo, a versão do texto igual à da política e os textos do cartão.
      Depois de ligar: os números do painel antes e depois não são comparáveis (visitas e plays sobem).
