# Rascunho: política de privacidade no modo sem aviso (legítimo interesse)

Status: **aprovado pelo advogado em 07/12/2026, sem mudanças, e no ar desde 07/12/2026** (política versão 2 e modo
ligado no painel). Plano: [0011](../plans/done/0011-rastreio-sem-aviso-legitimo-interesse.md).

Os trechos novos já estão em `frontend/app/privacidade/page.tsx`, versão 2. Eles entram no ar com o deploy do
frontend, e o modo é ligado no painel no mesmo dia (passo 3 abaixo).

Ordem para ligar o modo sem aviso:

1. O advogado revisa este rascunho: a base legal, o teste de balanceamento e os textos.
2. Os trechos aprovados entram na página, com `POLICY_VERSION` e `UPDATED_AT` novos (por exemplo, versão 2).
3. No painel, em Configurações › Privacidade, no mesmo dia:
    - o modo passa para "Sem aviso (legítimo interesse)";
    - a versão do texto fica igual à da política;
    - os textos do cartão de preferências são trocados.

A troca do modo exige subir a versão do texto. O painel recusa salvar sem isso.

## Pontos para o advogado decidir

- **Guia de cookies da ANPD (2022).** Ele indica o consentimento como a base mais adequada, em regra, para cookies
  de publicidade de terceiros (Pixel da Meta, Google Analytics). Este modo usa o legítimo interesse também para
  eles. Esse é o principal risco da mudança, e cabe ao advogado avaliar se aceita.
- **Teste de balanceamento.** O guia de legítimo interesse da ANPD (2024) pede o teste documentado, e a ANPD pode
  pedir o relatório de impacto (LGPD art. 10, § 3º). O resumo está abaixo. Ainda falta a versão final assinada.
- **Recusa só pelo rodapé (decisão D1 do usuário).** Não há aviso na primeira visita. A transparência fica na
  política e no link "Preferências de cookies", presente em todas as páginas dos dois sites.
- **Venda sem visitante (decisão D2 do usuário).** A compra também vai à Meta e ao Google quando o script não
  rodou, por exemplo com bloqueador de anúncios. Ela leva o e-mail, o telefone e o nome em hash, como hoje. Só não
  vai para quem recusou no cadastro e para quem pediu exclusão.
- **Cookie do afiliado (`_trck_aff`).** A revisão dele já estava pendente e não muda com este plano.

## Teste de balanceamento (resumo)

| Etapa                    | Conteúdo                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finalidade legítima      | Medir de onde vêm as visitas e as vendas, avaliar e otimizar os anúncios pagos e informar às plataformas de anúncio as compras concluídas. É uma situação concreta da atividade da empresa, que vende assinaturas por anúncios (art. 10, I).                                                                                                       |
| Necessidade              | Só os dados listados na seção 2: identificador aleatório, origem da visita, páginas e ações, progresso do vídeo, IP e navegador (prazos curtos) e, no cadastro ou na compra, e-mail, telefone e nome **em hash** para a Meta. Sem CPF, chave Pix, senha ou dado sensível. Sem venda de dados.                                                      |
| Expectativa do titular   | Quem chega por um anúncio da Meta e se cadastra num serviço pago espera que a empresa saiba de qual anúncio veio e que a compra seja contada. Não espera perfil fora disso. Por isso a medição se limita aos sites da Rastrewin.                                                                                                                   |
| Salvaguardas             | Recusa a qualquer momento pelo rodapé, com efeito imediato: os cookies são apagados e o envio para. A recusa vale por 1 ano. Registro da base legal por visitante. Prazos de retenção automáticos (seção 7 da política). Pedidos de acesso e exclusão pelo formulário. E-mail, telefone e nome só em hash para a Meta, e nada disso vai ao Google. |
| Direitos e liberdades    | Impacto baixo: dados de navegação no próprio site, sem decisão automatizada sobre a pessoa e sem dado sensível. O maior impacto é o compartilhamento com a Meta e o Google, que usam os dados também para os próprios fins. É o ponto que o guia de cookies da ANPD trata com mais cautela.                                                        |
| Conclusão (para validar) | O legítimo interesse prevalece desde que se mantenham as salvaguardas e a política explique a base, o compartilhamento e a recusa.                                                                                                                                                                                                                 |

## Trechos novos da política

Só as partes que mudam. O resto da política fica como está, exceto os ajustes das seções 10, 12 e 13 (abaixo).

### Seção 2. Dados que coletamos (4º item da lista)

> Coletados na navegação, **a menos que você recuse em "Preferências de cookies"** (no rodapé de todas as páginas):
> um identificador aleatório do visitante, as páginas e ações no site (como iniciar o cadastro ou o pagamento), a
> origem da visita (parâmetros de campanha, como utm_source, e o identificador do clique em anúncios da Meta), o
> quanto você assistiu do vídeo de apresentação, o endereço IP e o navegador (usados para estimar cidade e estado e
> para a plataforma de anúncios reconhecer a visita) e, quando você informa seu e-mail no site ou se cadastra,
> e-mail, telefone e nome, para ligar a compra à visita que a originou.

Parágrafo depois da lista, no lugar do atual:

> Se você recusar, guardamos apenas a sua escolha (no seu navegador) e um registro anônimo de que ela foi feita, com
> data, versão deste texto e página. Esse registro não tem IP, navegador ou qualquer dado que identifique você.

(O parágrafo não muda: a recusa continua registrada do mesmo jeito.)

### Seção 3. Bases legais (5º item da lista)

> Medir de onde vêm as visitas e as compras, avaliar nossos anúncios e informar à Meta e ao Google as compras
> concluídas: **legítimo interesse (art. 7º, IX, e art. 10)**. Fizemos uma avaliação que considera a finalidade, a
> necessidade de cada dado, o que você pode esperar e as salvaguardas abaixo. Você pode se opor a qualquer momento em
> "Preferências de cookies", no rodapé, sem prejuízo do uso do site. Se você já tinha aceitado o aviso de cookies,
> o seu consentimento continua registrado.

### Seção 4. Com quem compartilhamos

- Título do item da Meta: "Meta (Facebook e Instagram), a menos que você recuse:". O texto do item não muda.
- Título do item do Google: "Google (Google Analytics), a menos que você recuse:". O texto do item não muda.
- Parágrafo depois da lista:

> A Meta e o Google tratam esses dados também conforme as políticas de privacidade deles. Quem recusa em
> "Preferências de cookies" não tem nenhum dado de navegação ou de compra enviado a essas plataformas a partir da
> recusa. Compras feitas sem que o site tenha registrado a sua visita (por exemplo, com bloqueador de anúncios)
> também são informadas à Meta e ao Google, com e-mail, telefone e nome embaralhados (hash), exceto se você tiver
> recusado no cadastro.

### Seção 6. Cookies (1º parágrafo)

> Usamos cookies de **marketing e medição** desde a sua primeira visita, com base no nosso legítimo interesse
> (seção 3), e você pode desligá-los quando quiser: pelo botão abaixo ou por "Preferências de cookies", no rodapé de
> todas as páginas. Ao desligar, apagamos os cookies de marketing do seu navegador, paramos de enviar dados à Meta e
> ao Google e guardamos a sua escolha por 1 ano. O site funciona do mesmo jeito. O cookie necessário
> **\_trck_aff** continua como hoje: se você chegar por um link de afiliado, ele guarda somente o código do afiliado,
> por 30 dias, para que a comissão devida a ele possa ser apurada e paga.

O 2º parágrafo ("Você pode mudar de ideia...") sai: o 1º já explica como desligar. A tabela de cookies não muda.

### Seções 10, 12 e 13 (aprovadas em 07/12, depois do restante)

- Seção 10, item da recusa: "**Desligar os cookies de marketing e medição** (ou retirar o consentimento, se você
  tinha aceitado): use "Preferências de cookies", no rodapé do site ou na seção 6."
- Seção 12: "A Meta e o Google, a menos que você recuse os cookies de marketing e medição, ..." (o resto não muda).
- Seção 13, última frase: "Quando mudarmos o que coletamos ou com quem compartilhamos, atualizamos esta página, com
  a data e o número da versão."

## Textos do cartão de preferências (painel)

Ficam em Configurações › Privacidade. No modo sem aviso, o cartão só abre pelo link do rodapé, já com "Marketing e
medição" ligado. Os campos que não aparecem aqui ficam com o texto padrão.

| Campo                            | Texto novo                                                                                                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Título                           | Sua privacidade                                                                                                                                                                                                                                          |
| Texto principal                  | Usamos cookies próprios, da Meta (Facebook e Instagram) e do Google para medir de onde vêm as visitas e as compras e melhorar nossos anúncios, com base no nosso legítimo interesse. Você pode desligar quando quiser, e o site funciona do mesmo jeito. |
| Descrição de marketing e medição | O mesmo texto de hoje (o que é coletado não muda).                                                                                                                                                                                                       |
| Botão Recusar                    | Desligar tudo                                                                                                                                                                                                                                            |
| Botão Aceitar                    | Manter ligado                                                                                                                                                                                                                                            |
| Botão Salvar escolha             | Salvar escolha                                                                                                                                                                                                                                           |

O resumo da barra fina (`summary`) não aparece nesse modo.
